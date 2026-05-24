const p = require('pinterest.js');

function normalizePins(result) {
  if (!result) return [];
  if (Array.isArray(result.response)) return result.response;
  if (Array.isArray(result.result)) return result.result;
  if (Array.isArray(result.data)) return result.data;
  return [];
}

async function pinterestSearch(query, count = 10) {
  const result = await p.searchPins(query, { limit: count });
  return normalizePins(result);
}

async function pinterestHome(count = 10) {
  const result = await p.searchPins('trending', { limit: count });
  return normalizePins(result);
}

async function pinterestCategory(category, count = 10) {
  const result = await p.searchPins(`${category} wallpaper`, { limit: count });
  return normalizePins(result);
}

async function pinterestByPrompt(prompt, count = 10) {
  const result = await p.searchPins(prompt, { limit: count });
  return normalizePins(result);
}

async function run() {
  const mode = process.argv[2];
  const query = process.argv[3] || 'nature 4k';
  const countArg = process.argv.find((a) => a.startsWith('--count='));
  const count = Number.parseInt(countArg?.split('=')[1] || '10', 10) || 10;

  let pins = [];
  if (mode === 'home') pins = await pinterestHome(count);
  else if (mode === 'search') pins = await pinterestSearch(query, count);
  else if (mode === 'category') pins = await pinterestCategory(query, count);
  else if (mode === 'prompt') pins = await pinterestByPrompt(query, count);
  else if (mode === 'all') pins = await pinterestSearch(query, count);
  else {
    console.log('Usage: node pinterest-api.js <home|search|category|prompt|all> [query] [--count=N]');
    process.exit(0);
  }

  console.log(`Found ${pins.length} pins:`);
  console.log(JSON.stringify(pins, null, 2));
}

run().catch((e) => {
  console.error('Error:', e?.message || e);
  process.exit(1);
});
