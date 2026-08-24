// reels_catalog.js — Generates 2000 reels for the Hi Photos reels page
// Run once: node reels_catalog.js > src/reels_catalog.json

const REEL_VIDEOS = [
  "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
  "https://media.w3.org/2010/05/sintel/trailer.mp4",
  "https://media.w3.org/2010/05/bunny/trailer.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/SubaruOutbackOnStreetAndDirt.mp4",
  "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
];

const REEL_CATEGORIES = [
  "Style & Outfits", "Travel & Nature", "Design & Art", "Food & Coffee",
  "Architecture", "Fitness & Health", "Photography Tips", "Anime & Ghibli",
  "Wallpapers & Art", "Nail Art Ideas", "Tech & Gadgets", "Music & Dance",
  "Pet Life", "Street Photography", "Minimal Aesthetic", "Dark Academia",
  "Cottagecore", "Cyberpunk Vibes", "Retro & Vintage", "Luxury Lifestyle",
];

const REEL_TITLES = {
  "Style & Outfits": ["Golden hour fashion reel", "Streetwear drop fit check", "Minimal capsule wardrobe inspo", "Layering masterclass for fall", "Thrift flip transformation", "Monochrome outfit ideas", "Date night dress code", "Sneaker collection showcase"],
  "Travel & Nature": ["Hidden waterfall discovery", "Sunset timelapse compilation", "Mountain peak drone flyover", "Cabin in the woods vibes", "Beach waves ASMR", "Northern lights timelapse", "Jungle trek adventure", "Desert dune boarding"],
  "Design & Art": ["Ceramic pottery process", "Digital art speed paint", "Interior room makeover", "Typography poster design", "Watercolor technique tutorial", "Street mural timelapse", "Logo design process", "Sculpture reveal"],
  "Food & Coffee": ["Latte art technique", "Street food compilation", "Recipe matcha cheesecake", "Sourdough bread scoring", "Cocktail mixing tutorial", "Sushi plating perfection", "Vegan meal prep ideas", "Chocolate tempering magic"],
  "Architecture": ["Brutalist building tour", "Tiny house walkthrough", "Skyscraper construction timelapse", "Glass house in the forest", "Japanese temple details", "Modern stairway design", "Rooftop garden build", "Hidden door mechanism"],
  "Fitness & Health": ["Morning yoga flow routine", "Calisthenics progression", "Home gym setup tour", "Rock climbing send", "Meditation session guide", "Dance cardio workout", "Mobility stretches routine", "Running form analysis"],
  "Photography Tips": ["Golden hour shooting tips", "Portrait lighting setup", "Phone photography hacks", "Composition rules explained", "Night photography tutorial", "Macro photography secrets", "Editing workflow breakdown", "Behind the scenes shoot"],
  "Anime & Ghibli": ["Ghibli inspired landscapes", "Anime sunset timelapse", "Manga panel recreation", "Cosplay transformation", "Anime voice acting practice", "Chibi character animation", "Studio Ghibli room tour", "Anime food recreation"],
  "Wallpapers & Art": ["Gradient wallpaper creation", "Abstract art process", "Neon glow wallpaper design", "Nature wallpaper timelapse", "Geometric pattern art", "Space wallpaper compilation", "Floral illustration timelapse", "Dark mode wallpaper pack"],
  "Nail Art Ideas": ["Chrome nail tutorial", "French tip redesign", "Seasonal nail art ideas", "Gel nail application", "Minimal nail art inspo", "3D nail art showcase", "Color changing nails", "Press-on nail haul"],
  "Tech & Gadgets": ["Mechanical keyboard sound test", "Drone reveal unboxing", "Smart home setup tour", "Camera gear collection", "Phone case comparison", "Gaming setup tour", "3D printing timelapse", "Robot assembly process"],
  "Music & Dance": ["Beatbox freestyle session", "Guitar fingerstyle cover", "Choreography breakdown", "Vinyl record collection", "Piano improvisation", "DJ mixing tutorial", "A cappella harmony stack", "Bongo drum rhythm"],
  "Pet Life": ["Cat vs cucumber compilation", "Dog parkour training", "Puppy first snow reaction", "Parrot talking compilation", "Bunny zoomies moment", "Aquarium setup tour", "Hedgehog bath time", "Reptile feeding routine"],
  "Street Photography": ["Tokyo neon streets at night", "New York candid moments", "London rain reflections", "Marrakech market colors", "Seoul street food scene", "Istanbul bazaar tour", "Paris cafe culture", "Mumbai local train life"],
  "Minimal Aesthetic": ["Clean desk setup tour", "Minimalist home tour", "Capsule wardrobe essentials", "White room aesthetic", "Simple cooking process", "Zen garden creation", "Monochrome photography", "Negative space art"],
  "Dark Academia": ["Library aesthetic tour", "Vintage book collection", "Typewriter writing session", "Candle lit study setup", "Leather journal unboxing", "Classical music study session", "Old map exploration", "Antique camera collection"],
  "Cottagecore": ["Garden harvest timelapse", "Sourdough baking process", "Pressed flower art", "Vintage dress collection", "Herb garden tour", "Fairy light room setup", "Handmade candle process", "Rustic kitchen tour"],
  "Cyberpunk Vibes": ["Neon city timelapse", "RGB lighting setup tour", "Holographic display demo", "Futuristic fashion lookbook", "Digital rain animation", "Neon sign creation", "LED room transformation", "Sci-fi prop making"],
  "Retro & Vintage": ["Vinyl record spinning", "Vintage camera collection", "Retro gaming setup", "80s fashion recreation", "Polaroid instant photos", "Classic car restoration", "Vintage poster design", "Film photography process"],
  "Luxury Lifestyle": ["Supercar garage tour", "Yacht interior walkthrough", "Watch collection showcase", "Luxury hotel room tour", "Fine dining experience", "Private jet interior", "Designer bag collection", "Penthouse apartment tour"],
};

const REEL_AUTHORS = [
  "StyleDiaries", "NatureVibes", "ArtByHand", "CoffeeCrafter", "ArchDigest",
  "FitFamDaily", "PhotoMaster", "AnimeWorld", "WallpaperKing", "NailArtPro",
  "TechReviewer", "MusicBeats", "PetLoversClub", "StreetLens", "MinimalLife",
  "AcademiaVibes", "CottageCore", "CyberPunkArt", "RetroStyle", "LuxuryLife",
];

const reels = Array.from({ length: 2000 }, (_, i) => {
  const cat = REEL_CATEGORIES[i % REEL_CATEGORIES.length];
  const titles = REEL_TITLES[cat] || [`${cat} reel`];
  const title = titles[i % titles.length];
  const videoUrl = REEL_VIDEOS[i % REEL_VIDEOS.length];
  const author = REEL_AUTHORS[i % REEL_AUTHORS.length];
  const seed = `${cat}_${i}`.replace(/[^a-z0-9]/gi, "_").toLowerCase();
  return {
    title: i > 0 && i % titles.length === 0 ? `${title} #${Math.floor(i / titles.length) + 1}` : title,
    description: `${cat} content from Hi Photos Reels — reel #${i + 1} of 2000.`,
    videoUrl,
    imageUrl: `https://picsum.photos/seed/${seed}/400/700`,
    category: cat,
    tags: ["reels", cat.toLowerCase().split(" ")[0], "video"],
    authorName: author,
  };
});

console.log(JSON.stringify(reels));
