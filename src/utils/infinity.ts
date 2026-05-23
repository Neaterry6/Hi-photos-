import { Pin } from "../types";

// Unsplash collection keywords matching categories exactly
const UNSPLASH_COLLECTIONS: Record<string, string[]> = {
  "architecture": [
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c", // brutalist
    "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0", // modern living
    "https://images.unsplash.com/photo-1616594039964-ae9021a400a0", // bedroom
    "https://images.unsplash.com/photo-1512917774080-9991f1c4c750", // coastal villa
    "https://images.unsplash.com/photo-1513694203232-719a280e022f", // skylight room
    "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb", // premium house
    "https://images.unsplash.com/photo-1580587771525-78b9dba3b914", // mansion
    "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab", // skyscraper
    "https://images.unsplash.com/photo-1448630360428-654a95b32044", // scenic city block
    "https://images.unsplash.com/photo-1513584684374-8bab748fbf90", // tech smart home
    "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688", // interior warm
    "https://images.unsplash.com/photo-1497366216548-37526070297c", // minimalist loft
    "https://images.unsplash.com/photo-1493809842364-78817add7ffb", // parisian window
    "https://images.unsplash.com/photo-1513694203232-719a280e022f"  // scandi loft
  ],
  "design & art": [
    "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe", // riso
    "https://images.unsplash.com/photo-1581291518633-83b4ebd1d83e", // neobrutalist
    "https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5", // monet
    "https://images.unsplash.com/photo-1550684848-fac1c5b4e853", // dark brutalist logo
    "https://images.unsplash.com/photo-1506744038136-46273834b3fb", // natural art
    "https://images.unsplash.com/photo-1541701494587-cb58502866ab", // color waves
    "https://images.unsplash.com/photo-1549490349-8643362247b5", // canvas art
    "https://images.unsplash.com/photo-1513519245088-0e12902e5a38", // minimal gallery
    "https://images.unsplash.com/photo-1617396900799-f4ec2b43c7ae", // neon render
    "https://images.unsplash.com/photo-1561715276-a2d087060f1d", // conceptual illustration
    "https://images.unsplash.com/photo-1558591710-4b4a1ae0f04d", // abstract design
    "https://images.unsplash.com/photo-1547891654-e66ed7edd96c", // colorful paints
    "https://images.unsplash.com/photo-1533090161767-e6ffed986c88"  // sculpture studio
  ],
  "travel & nature": [
    "https://images.unsplash.com/photo-1527004013197-933c4bb611b3", // norway
    "https://images.unsplash.com/photo-1503899036084-c55cdd92da26", // kyoto
    "https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9", // namibia
    "https://images.unsplash.com/photo-1472214222541-d510753a4707", // valley landscape
    "https://images.unsplash.com/photo-1469474968028-56623f02e42e", // mountain hike
    "https://images.unsplash.com/photo-1441974231531-c6227db76b6e", // glowing forest
    "https://images.unsplash.com/photo-1501785888041-af3ef285b470", // lake reflection
    "https://images.unsplash.com/photo-1433832597026-63a5d10d98ef", // turquoise ocean
    "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05", // morning hills
    "https://images.unsplash.com/photo-1447752875215-b2761acb3c5d", // woodland bridge
    "https://images.unsplash.com/photo-1510784722466-f2aa9c52253d", // ocean beach sunset
    "https://images.unsplash.com/photo-1475924156734-496f6cac6ec1", // solar ocean
    "https://images.unsplash.com/photo-1426604966848-d7adac402bff"  // glacial valleys
  ],
  "food & coffee": [
    "https://images.unsplash.com/photo-1541167760496-1628856ab772", // sourdough & brew
    "https://images.unsplash.com/photo-1536256263959-770b48d82b0a", // matcha ceremony
    "https://images.unsplash.com/photo-1512621776951-a57141f2eefd", // citrus salad
    "https://images.unsplash.com/photo-1504674900247-0877df9cc836", // cooked meat steak flatlay
    "https://images.unsplash.com/photo-1498837167922-ddd27525d352", // organic berry waffles
    "https://images.unsplash.com/photo-1490645935967-10de6ba17061", // veggie buddha bowls
    "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1", // exquisite dynamic pasta
    "https://images.unsplash.com/photo-1482049016688-2d3e1b311543", // healthy avocado toast
    "https://images.unsplash.com/photo-1488900128323-21503983a07e", // fruit popsicle setup
    "https://images.unsplash.com/photo-1511920170033-f8396924c348", // morning coffee pouring
    "https://images.unsplash.com/photo-1473093295043-cdd812d0e601", // italian summer salads
    "https://images.unsplash.com/photo-1506084868230-bb9d95c24759"  // luxury soufflé
  ],
  "style & outfits": [
    "https://images.unsplash.com/photo-1483985988355-763728e1935b", // wool coat
    "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f", // techwear
    "https://images.unsplash.com/photo-1509631179647-0177331693ae", // linen set
    "https://images.unsplash.com/photo-1490481651871-ab68de25d43d", // high-end dresses
    "https://images.unsplash.com/photo-1539109136881-3be0616acf4b", // luxury trenchcoat
    "https://images.unsplash.com/photo-1505022610485-0249ba5b3675", // warm corduroy look
    "https://images.unsplash.com/photo-1512436991641-6745cdb1723f", // minimal beige pants and loafers
    "https://images.unsplash.com/photo-1529139574466-a303027c1d8b", // street knitwear
    "https://images.unsplash.com/photo-1485230895905-ec40ba36b9bc", // elegant designer boots
    "https://images.unsplash.com/photo-1485968579580-b6d095142e6e", // minimalist accessorizing
    "https://images.unsplash.com/photo-1551488831-00ddcb6c6bd3"  // smart leather tailoring
  ],
  // Extra fun categories requested in screenshot / cues
  "wallpapers & art": [
    "https://images.unsplash.com/photo-1563089145-599997674d42", // neon energy 3D wallpaper
    "https://images.unsplash.com/photo-1620641788421-7a1c342ea42e", // elegant holographics
    "https://images.unsplash.com/photo-1554034483-04fda0d3507b", // colorful dynamic sky
    "https://images.unsplash.com/photo-1579546929518-9e396f3cc809", // neon organic lights
    "https://images.unsplash.com/photo-1518531933037-91b2f5f229cc", // beautiful macro leaf rain
    "https://images.unsplash.com/photo-1541701494587-cb58502866ab"  // high res glowing abstract
  ],
  "nail art ideas": [
    "https://images.unsplash.com/photo-1604654894610-df63bc536371", // emerald polish
    "https://images.unsplash.com/photo-1632345031435-8797b2d58045", // minimal manicure detail
    "https://images.unsplash.com/photo-1519014816548-bf5fe059798b", // luxury gold accents nails
    "https://images.unsplash.com/photo-1607779097040-26e80aa78e66"  // cute patterned nails
  ],
  "neymar & sports": [
    "https://images.unsplash.com/photo-1508098682722-e99c43a406b2", // stadium lights
    "https://images.unsplash.com/photo-1518063319789-7217e6706b04", // soccer player kicks
    "https://images.unsplash.com/photo-1516567727245-ad3c14f0e272", // sports grass arena
    "https://images.unsplash.com/photo-1529900748604-07564a03e7a6"  // football background
  ],
  "tom's icon & anime": [
    "https://images.unsplash.com/photo-1578632767115-351597cf2477", // aesthetic anime girl graffiti
    "https://images.unsplash.com/photo-1607604276583-eef5d076aa5f", // cyberpunk Tokyo comic neon
    "https://images.unsplash.com/photo-1534447677768-be436bb09401", // fantasy dark skyline
    "https://images.unsplash.com/photo-1614850523459-c2f4c699c52e"  // retro futuristic grid layout
  ]
};

const RANDOM_TITLES: Record<string, string[]> = {
  "architecture": [
    "Luminous Floating Living Area", "Monochrome Floating Pavillion", "Teak & Terrazzo Masterpiece", 
    "Mid-Century Warm Oasis", "Cantilevered Raw Concrete Study", "Minimalist Oak & Clay Bedroom",
    "Hidden Courtyard Sun-deck", "Textured Cedar Forest Kabin", "Stark Geometric Glasshouse",
    "Subterranean Gallery Lounge"
  ],
  "design & art": [
    "Overlapping Risograph Geometry", "Grotesque Neo-Brutalist Layout", "Teal Soft-Water Oil Painting",
    "Futuristic Holographic Poster", "Speckled Ink Bauhaus Print", "Deconstructed Asymmetrical UI Grids",
    "Monochrome Grainy Concept Sketch", "Cyberpunk Matte Palette Set", "Brushed Brass Exhibition Pillar"
  ],
  "travel & nature": [
    "Norway Golden Valley Dawn", "Misty Bamboo Stone Path Kyōto", "Namibia Starry Ridge Ridge",
    "Dolomites Obsidian Lake Reflections", "Emerald Cascading Forest Bridges", "Craggy Obsidian Cliff Paths",
    "Breezy Salty Shoreline Winds", "Glacial Valley Fog Rising", "Cretan Turquoise Marine Shell"
  ],
  "food & coffee": [
    "Speckled Clay Ceremonial Matcha", "Organic Blood-Orange Thyme Honey", "Hand-ground Espresso Flatlay",
    "Wildberry Waffles & Maple Infusion", "Vibrant Harvest Buddha Bowl", "Gourmet Pan-seared Crumb",
    "Double-walled Cortado Glass Warmth", "Salted Rosemary Sourdough", "Chilled Citrus Thyme Elixir"
  ],
  "style & outfits": [
    "Heavy Charcoal Double-Breasted Master", "Cream Linen Vintage Breeze set", "All-black Tactical Utility Coat",
    "Oversized Pleated Off-White Slacks", "Corduroy Earthy Layering Set", "Boxy Wool Knitwear Slouch",
    "Distressed Leather Chunky Boots", "Minimal Gold Fine Band Trio", "Tailored Cashmere Autumn Silhouette"
  ],
  "wallpapers & art": [
    "Emerald Energy Pulsing Field", "Glitch Matte Cyber Holographics", "Vaporwave Solar Flare Loop", "Iridescent Glass Distortion"
  ],
  "nail art ideas": [
    "Emerald Marble Pattern Polish", "Clean Chrome Minimal Outline", "Speckled Quartz Nail Accents", "Glossy Tortoise Shell tips"
  ],
  "neymar & sports": [
    "Best Goal Stadium Pulse", "Sublime Penalty Grass Angle", "Neymar Football Freeform Skill", "Cadmium Green Arena lights"
  ],
  "tom's icon & anime": [
    "Toms Suited Cyber Silhouette", "Neon corridor Alley walking", "Vaporwave Anime Raindrop Studio", "Aesthetic Retro Cartoon Sketch"
  ]
};

const RANDOM_AUTHORS = [
  { name: "Sora Takahashi", avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Sora" },
  { name: "Liam Vane", avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Liam" },
  { name: "Elena Rostova", avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Elena" },
  { name: "Studio Minimal", avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Studio" },
  { name: "The Style Lab", avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Style" },
  { name: "Craft & Found", avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Craft" },
  { name: "Aesthetic Core", avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Aesthetic" },
  { name: "Neymar Fan Club", avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=NeyFan" },
  { name: "Emerald Energy Design", avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Emerald" }
];

export function generateInfinityPins(category: string, count: number = 10, offset: number = 0): Pin[] {
  const normCategory = category.toLowerCase() === "all" ? "" : category.toLowerCase();
  
  // Find match pool
  let activeKeys = Object.keys(UNSPLASH_COLLECTIONS);
  if (normCategory) {
    const matchedKey = activeKeys.find(k => k.includes(normCategory) || normCategory.includes(k));
    if (matchedKey) {
      activeKeys = [matchedKey];
    }
  }

  const generated: Pin[] = [];
  for (let i = 0; i < count; i++) {
    const key = activeKeys[(offset + i) % activeKeys.length];
    const imageList = UNSPLASH_COLLECTIONS[key];
    const url = imageList[(offset + i) % imageList.length];
    
    // Aesthetic pairings
    const titleList = RANDOM_TITLES[key] || ["Aesthetic Visual Inspiration"];
    const title = titleList[(offset + i) % titleList.length] + ` / Vol. ${Math.floor((offset + i) / titleList.length) + 1}`;
    
    // Author
    const author = RANDOM_AUTHORS[(offset + i) % RANDOM_AUTHORS.length];
    const pinId = `infinity_${key.replace(/\s+/g, "_")}_${offset + i}_${Math.random().toString(36).substr(2, 5)}`;
    
    // Nice descriptive text
    const cleanCategoryCaps = key.split("&").map(s => s.trim().charAt(0).toUpperCase() + s.trim().slice(1)).join(" & ");
    
    generated.push({
      id: pinId,
      title: title,
      description: `Exploring raw depth and minimalistic framing. Curated specifically under the ${cleanCategoryCaps} gallery. A beautiful capture featuring organic shadows, high definition textures, and custom tones matching real-life inspiration.`,
      imageUrl: `${url}?auto=format&fit=crop&w=1600&q=80`,
      category: cleanCategoryCaps,
      tags: [key.split("&")[0].trim().replace(/\s+/g, ""), "aesthetic", "gallery", "uhd", "visuals"],
      authorId: `author_${offset + i}`,
      authorName: author.name,
      authorAvatar: author.avatar,
      likesCount: Math.floor(Math.random() * 500) + 12,
      likedBy: [],
      createdAt: new Date(Date.now() - (offset + i) * 3600000).toISOString()
    });
  }
  
  return generated;
}
