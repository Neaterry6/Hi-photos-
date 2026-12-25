const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_123";
const BOB_UID = "bob_456";

const [emulatorHost, emulatorPortStr] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085").split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  if (testEnv) await testEnv.clearFirestore();
});

test("Unauthenticated user denied on all collections", async () => {
  const unauth = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauth.collection("users").doc(ALICE_UID).get());
  await assertFails(unauth.collection("pins").where("publicVisible", "==", true).get());
  await assertFails(unauth.collection("communityMessages").where("publicVisible", "==", true).get());
});

test("Private user profile: owner CRUD succeeds, cross-user & ghost field denied", async () => {
  const alice = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bob = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = new Date(Date.now() - 2000);

  await assertSucceeds(
    alice.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "Alice",
      email: "alice@example.com",
      themeKey: "paper",
      gridDensity: "comfort",
      notificationsEnabled: true,
      createdAt: now,
      updatedAt: now,
    })
  );

  // Cross-user read denied (PII isolation)
  await assertFails(bob.collection("users").doc(ALICE_UID).get());

  // Valid partial update
  await assertSucceeds(
    alice.collection("users").doc(ALICE_UID).update({
      displayName: "Alice Curator",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Ghost field / privilege escalation denied
  await assertFails(
    alice.collection("users").doc(ALICE_UID).update({
      isAdmin: true,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Future timestamp rejected
  await assertFails(
    alice.collection("users").doc(ALICE_UID).update({
      bio: "future",
      updatedAt: new Date(Date.now() + 60000),
    })
  );
});

test("User-scoped boards, savedPins, aiChats enforce strict ownership", async () => {
  const alice = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bob = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = new Date(Date.now() - 2000);

  await assertSucceeds(
    alice.collection("users").doc(ALICE_UID).collection("boards").doc("board_1").set({
      userId: ALICE_UID,
      name: "Dream Homes",
      description: "Warm mid-century inspiration",
      pinIds: ["pin_1", "pin_2"],
      createdAt: now,
      updatedAt: now,
    })
  );
  await assertSucceeds(alice.collection("users").doc(ALICE_UID).collection("boards").get());
  await assertFails(bob.collection("users").doc(ALICE_UID).collection("boards").get());

  // Extra @DocumentId 'id' field rejected
  await assertFails(
    alice.collection("users").doc(ALICE_UID).collection("boards").doc("board_2").set({
      id: "board_2",
      userId: ALICE_UID,
      name: "Bad Board",
      pinIds: [],
      createdAt: now,
      updatedAt: now,
    })
  );

  await assertSucceeds(
    alice.collection("users").doc(ALICE_UID).collection("savedPins").doc("pin_1").set({
      userId: ALICE_UID,
      title: "Mid-Century Modern Living Space",
      imageUrl: "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0",
      category: "Architecture",
      tags: ["architecture", "modern"],
      palette: ["#FAF8F3", "#122040"],
      createdAt: now,
      updatedAt: now,
    })
  );
  await assertFails(bob.collection("users").doc(ALICE_UID).collection("savedPins").get());

  await assertSucceeds(
    alice.collection("users").doc(ALICE_UID).collection("aiChats").doc("msg_1").set({
      userId: ALICE_UID,
      personaId: "helpful_friend",
      role: "user",
      content: "Suggest a Japandi color palette",
      createdAt: now,
    })
  );
  await assertFails(bob.collection("users").doc(ALICE_UID).collection("aiChats").get());
});

test("Community pins: aligned query succeeds, unfiltered query fails, likesCount update works", async () => {
  const alice = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bob = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = new Date(Date.now() - 2000);

  await assertSucceeds(
    alice.collection("pins").doc("pin_100").set({
      ownerId: ALICE_UID,
      authorName: "Alice",
      title: "Kyoto Lanterns",
      description: "Golden evening light",
      imageUrl: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26",
      category: "Travel & Nature",
      tags: ["kyoto", "travel"],
      publicVisible: true,
      likesCount: 0,
      createdAt: now,
      updatedAt: now,
    })
  );

  // Filtered query matches rule
  await assertSucceeds(alice.collection("pins").where("publicVisible", "==", true).get());
  await assertSucceeds(bob.collection("pins").where("publicVisible", "==", true).get());
  // Unfiltered query denied
  await assertFails(bob.collection("pins").get());

  // Non-owner can only update likesCount + updatedAt
  await assertSucceeds(
    bob.collection("pins").doc("pin_100").update({
      likesCount: 1,
      updatedAt: new Date(Date.now() - 1000),
    })
  );
  await assertFails(
    bob.collection("pins").doc("pin_100").update({
      title: "Hijacked",
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Comment create & read
  await assertSucceeds(
    bob.collection("pins").doc("pin_100").collection("comments").doc("c_1").set({
      userId: BOB_UID,
      authorName: "Bob",
      text: "Gorgeous shot!",
      publicVisible: true,
      createdAt: new Date(Date.now() - 500),
    })
  );
  await assertSucceeds(
    alice.collection("pins").doc("pin_100").collection("comments").where("publicVisible", "==", true).get()
  );
});

test("Community lounge messages enforce roomId enum and sender ownership", async () => {
  const alice = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bob = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = new Date(Date.now() - 2000);

  await assertSucceeds(
    alice.collection("communityMessages").doc("m_1").set({
      senderId: ALICE_UID,
      senderName: "Alice",
      roomId: "general",
      text: "Welcome to the design lounge!",
      publicVisible: true,
      createdAt: now,
      updatedAt: now,
    })
  );

  await assertSucceeds(
    bob.collection("communityMessages").where("publicVisible", "==", true).where("roomId", "==", "general").get()
  );
  await assertFails(bob.collection("communityMessages").get());
  await assertFails(bob.collection("communityMessages").doc("m_1").delete());

  await assertFails(
    alice.collection("communityMessages").doc("m_bad").set({
      senderId: ALICE_UID,
      senderName: "Alice",
      roomId: "invalid_room",
      text: "Nope",
      publicVisible: true,
      createdAt: now,
      updatedAt: now,
    })
  );
});

test("Admin moderation requires verified admin email; unverified and non-admin denied", async () => {
  const ADMIN_EMAIL = "akewusholaabdulbakri101@gmail.com";
  const alice = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bob = testEnv.authenticatedContext(BOB_UID).firestore();
  const unverifiedAdmin = testEnv
    .authenticatedContext("spoof_uid", {
      email: ADMIN_EMAIL,
      email_verified: false,
    })
    .firestore();
  const verifiedAdmin = testEnv
    .authenticatedContext("admin_uid", {
      email: ADMIN_EMAIL,
      email_verified: true,
    })
    .firestore();
  const now = new Date(Date.now() - 2000);

  await assertSucceeds(
    alice.collection("pins").doc("mod_pin").set({
      ownerId: ALICE_UID,
      authorName: "Alice",
      title: "Sample Community Pin",
      imageUrl: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26",
      category: "Architecture",
      publicVisible: true,
      likesCount: 0,
      createdAt: now,
      updatedAt: now,
    })
  );
  await assertSucceeds(
    alice.collection("pins").doc("mod_pin").collection("comments").doc("mod_c1").set({
      userId: ALICE_UID,
      authorName: "Alice",
      text: "Initial comment",
      publicVisible: true,
      createdAt: now,
    })
  );
  await assertSucceeds(
    alice.collection("communityMessages").doc("mod_msg").set({
      senderId: ALICE_UID,
      senderName: "Alice",
      roomId: "general",
      text: "Lounge message to moderate",
      publicVisible: true,
      createdAt: now,
      updatedAt: now,
    })
  );

  // Non-admin and unverified matching email denied
  await assertFails(bob.collection("pins").doc("mod_pin").update({ publicVisible: false, updatedAt: new Date(Date.now() - 1000) }));
  await assertFails(unverifiedAdmin.collection("pins").doc("mod_pin").update({ publicVisible: false, updatedAt: new Date(Date.now() - 1000) }));
  await assertFails(unverifiedAdmin.collection("pins").doc("mod_pin").delete());
  await assertFails(unverifiedAdmin.collection("pins").doc("mod_pin").collection("comments").doc("mod_c1").delete());
  await assertFails(unverifiedAdmin.collection("communityMessages").doc("mod_msg").delete());

  // Verified admin succeeds hiding/restoring and reading hidden pins
  await assertSucceeds(verifiedAdmin.collection("pins").doc("mod_pin").update({ publicVisible: false, updatedAt: new Date(Date.now() - 1000) }));
  await assertSucceeds(verifiedAdmin.collection("pins").get());
  await assertSucceeds(verifiedAdmin.collection("pins").doc("mod_pin").update({ publicVisible: true, updatedAt: new Date(Date.now() - 500) }));

  // Verified admin cannot read other user's private profile (PII stays isolated)
  await assertFails(verifiedAdmin.collection("users").doc(ALICE_UID).get());

  // Verified admin succeeds deleting comment, lounge message, and pin
  await assertSucceeds(verifiedAdmin.collection("pins").doc("mod_pin").collection("comments").doc("mod_c1").delete());
  await assertSucceeds(verifiedAdmin.collection("communityMessages").doc("mod_msg").delete());
  await assertSucceeds(verifiedAdmin.collection("pins").doc("mod_pin").delete());
});

