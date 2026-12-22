import { icon } from '../icons.mjs';

/**
 * The landing page.
 *
 * It is the first thing a visitor sees, so it has to answer three questions
 * quickly: what this is, why it is different, and how to get it. Written for
 * people first, and structured so search engines and AI assistants can quote
 * it: one h1, real headings, an answer-first intro, and a FAQ whose text is
 * the same as the FAQPage data in index.html.
 */

const FEATURES = [
  ['search', 'Find a picture by picture', 'Give it an image and it finds the same thing elsewhere, on the web and inside your own pins.'],
  ['spark', 'Real search, not a feed', 'Results come from live search, so you see what you asked for instead of what an advertiser paid for.'],
  ['board', 'Boards and albums', 'Boards for saving, albums for curating by hand, in the order you choose.'],
  ['chat', 'Talk to people', 'Messages and comments sit next to the pictures, not in a separate app.'],
  ['shield', 'No ads, no trackers', 'Nothing is sold. You can export your pins whenever you want.'],
  ['moon', 'Paper, or ink', 'A warm paper theme for the day and a deep ink one for the night.'],
];

const FAQ = [
  [
    'What is Hi Photos?',
    'Hi Photos is a picture app: save pictures and clips to boards, curate albums, search by image, and message other people, all on one paper-coloured screen.',
  ],
  [
    'Is Hi Photos free?',
    'Yes. There are no ads and no paid tiers, and nothing is sold.',
  ],
  [
    'Does it work on my phone?',
    'Yes. It is one responsive app: install it from the browser, or download the Android APK from this page. The layout reflows from a 390px phone up to a wide desktop.',
  ],
  [
    'How do I search by image?',
    'Tap the picture icon in the search box (or the small one in the corner) and pick an image. It finds look-alike pictures on the web and similar pins inside Hi Photos.',
  ],
  [
    'Where do the pictures come from?',
    'From live Pinterest search, from public image indexes, and from pins that people upload here. Each card says where its picture came from.',
  ],
  [
    'Can I keep my data?',
    'Yes. Albums export to a printable page, and agent keys let your own tools post and read pins for you.',
  ],
];

function appPreview() {
  return `
    <div class="shot-frame" aria-hidden="true">
      <div class="shot-inner">
        <div class="shot-row"><span class="shot-logo">Hi</span><span class="shot-bar"></span></div>
        <div class="shot-grid">
          ${Array.from({ length: 9 }, (_, i) => `
            <span class="shot-tile" style="height:${90 + ((i * 37) % 60)}px">
              <img data-shot alt="" loading="lazy" />
            </span>`).join('')}
        </div>
      </div>
    </div>`;
}

export function landingPage() {
  return `
    <main class="landing" id="main">
      <section class="landing-hero" aria-labelledby="hero-title">
        <p class="hand" style="font-size:24px;margin:0 0 8px">a calmer place for pictures</p>
        <h1 class="landing-title" id="hero-title">Hi <span>Photos</span></h1>
        <p class="landing-lede">
          Hi Photos is a picture app for keeping what you like: save pictures and clips,
          find a picture by showing it another picture, and talk to people about them.
          No ads, no feed deciding what you see next.
        </p>
        <div class="landing-cta">
          <a class="btn primary" id="installBtn" href="/hi-photos.apk" download
             style="height:52px;padding:0 28px;font-size:16px">
            ${icon('download', 18)} Get the app
          </a>
          <button class="btn" id="iosBtn" type="button" style="height:52px;padding:0 24px;font-size:15px">
            ${icon('users', 18)} iPhone / iPad
          </button>
          <a class="btn ghost" href="#/explore" style="height:52px;padding:0 18px;font-size:15px">Browse in browser</a>
        </div>
        <div id="iosHint" hidden class="card" style="max-width:520px;margin:16px auto 0;text-align:left">
          <h3 style="margin:0 0 8px">Install on iPhone or iPad</h3>
          <ol style="margin:0;padding-left:20px;color:var(--ink-soft)">
            <li>Open this site in <strong>Safari</strong>.</li>
            <li>Tap the <strong>Share</strong> button (the square with an arrow).</li>
            <li>Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
          </ol>
          <p class="muted" style="margin:10px 0 0;font-size:13px">
            It then opens full screen like an app. There is no iOS app file to download:
            Apple only allows installable apps signed with their developer account.
          </p>
        </div>
        <p class="muted" id="installHint" style="font-size:13.5px;margin-top:10px">
          Android: downloads the app (APK). iPhone / iPad: install it from Safari in two taps.
        </p>
      </section>

      <section class="landing-cards" aria-label="What it does">
        ${FEATURES.map(([ic, title, text]) => `
          <article class="landing-card">
            <span class="landing-ic" aria-hidden="true">${icon(ic, 20)}</span>
            <h3>${title}</h3>
            <p>${text}</p>
          </article>`).join('')}
      </section>

      <section class="landing-gallery" aria-labelledby="gallery-title">
        <h2 id="gallery-title">A look inside</h2>
        <p class="soft" style="margin-top:0;max-width:60ch">
          Real pictures from the feed, not stock art: one piece flips through them like a book,
          the other stacks them like prints in a sleeve.
        </p>
        <div class="showcase">
          <figure class="showcase-item">
            <div class="book" id="landingBook" aria-hidden="true">
              <div class="book-page" data-page="0"><img alt="" /></div>
              <div class="book-page" data-page="1"><img alt="" /></div>
              <div class="book-page" data-page="2"><img alt="" /></div>
              <div class="book-cover"><span>Hi</span></div>
            </div>
            <figcaption>Flip through</figcaption>
          </figure>
          <figure class="showcase-item">
            <div class="album-stack" id="landingStack" aria-hidden="true">
              <span class="album-empty"></span>
            </div>
            <figcaption>Saved albums</figcaption>
          </figure>
        </div>
      </section>

      <section class="landing-shot" aria-labelledby="look-title">
        ${appPreview()}
        <div>
          <h2 id="look-title" style="font-family:var(--font-display);font-size:28px;letter-spacing:-0.02em;margin:0 0 10px">Made to be looked at</h2>
          <p class="soft" style="margin:0 0 8px">
            A masonry feed that keeps each picture's own shape, a pin page with the actions
            where your thumb is, and a bottom tab bar on the phone.
          </p>
          <p class="muted" style="margin:0">Works at 390px and at 1920px. One app, no separate mobile site.</p>
        </div>
      </section>

      <section class="landing-faq" aria-labelledby="faq-title">
        <h2 id="faq-title">Questions people ask</h2>
        ${FAQ.map(([q, a]) => `
          <details class="faq">
            <summary>${q}</summary>
            <p>${a}</p>
          </details>`).join('')}
      </section>

      <section class="landing-final" aria-labelledby="start-title">
        <h2 id="start-title">Start with one picture.</h2>
        <div class="landing-cta" style="justify-content:center">
          <a class="btn primary" href="#/signup" style="height:50px;padding:0 26px">Create an account</a>
          <a class="btn" href="#/explore" style="height:50px;padding:0 22px">Just browse</a>
        </div>
        <p class="muted" style="font-size:12.5px;margin-top:18px">hiphotos.brokenvzn.de5.net</p>
      </section>
    </main>`;
}

export { FAQ, FEATURES };
