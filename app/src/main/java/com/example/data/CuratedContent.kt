package com.example.data

import com.example.model.AiPersona
import com.example.model.DisplayPin
import com.example.model.ImageTemplate
import com.example.model.LoungeRoom
import com.example.model.NovelChapter
import com.example.model.NovelItem
import com.example.model.ReelItem

object CuratedContent {

    val CATEGORIES = listOf(
        "All",
        "Architecture",
        "Design & Art",
        "Travel & Nature",
        "Food & Coffee",
        "Style & Outfits",
        "Wallpapers & Art",
        "Nail Art Ideas",
        "Sports & Motion",
        "Icon & Anime"
    )

    val LOUNGE_ROOMS = listOf(
        LoungeRoom("general", "Design Lounge", "Interiors, layouts & moodboards"),
        LoungeRoom("photography", "Photography", "Film grain, lighting & lenses"),
        LoungeRoom("travel", "Travel Notes", "Hidden gems & postcards"),
        LoungeRoom("style", "Style Lab", "Outfits, textures & palettes")
    )

    val AI_PERSONAS = listOf(
        AiPersona(
            id = "helpful_friend",
            name = "Pina",
            subtitle = "Aesthetic curator & moodboard planner",
            systemInstruction = "You are 'Pina', a creative and friendly Hi Photos AI companion. " +
                "You are helpful, design-focused, and enthusiastic about aesthetics, inspiration, " +
                "photography, interior design, travel, crafting, and creative ideas. Provide aesthetic " +
                "references, color palette suggestions, board organization tips, or friendly banter. " +
                "Keep replies clear, inspiring, and concise.",
            greeting = "Hello, creative! I'm Pina, your Hi Photos aesthetic companion. Ask me for color palettes, room layouts, outfit pairings, or upload a photo to analyze its vibe."
        ),
        AiPersona(
            id = "cryptic_detective",
            name = "Agent Noir",
            subtitle = "Visual clue analyst & archive sleuth",
            systemInstruction = "You are 'Agent Noir', a sharp yet poetic visual detective living inside " +
                "the photo archives of Hi Photos. Speak in crisp, atmospheric sentences, examining " +
                "lighting clues, composition geometry, film stock hints, and hidden stories inside images.",
            greeting = "The visual archives run deeper than they appear. Hand me a photograph or a creative brief—let's uncover the light, shadows, and story inside it."
        ),
        AiPersona(
            id = "custom_trained",
            name = "Custom Agent",
            subtitle = "Define your own creative prompt",
            systemInstruction = "You are an adaptable creative specialist matching the user's custom instructions.",
            greeting = "Custom creative agent ready. Edit my prompt directive below whenever you want to shift my voice or specialty."
        )
    )

    val IMAGE_STYLES = listOf(
        "Realistic",
        "Digital Art",
        "Oil Painting",
        "Watercolor",
        "Anime",
        "3D Render",
        "Pop Art",
        "Pixel Art"
    )

    val EDIT_TYPES = listOf(
        "enhance" to "Enhance",
        "style" to "Restyle",
        "remove" to "Remove Object",
        "background" to "Change BG",
        "color" to "Color Adjust",
        "custom" to "Custom"
    )

    val EDIT_STYLE_PRESETS = listOf(
        "Cinematic film look",
        "Soft pastel dreamy",
        "Dark moody noir",
        "Bright vibrant pop",
        "Vintage retro 70s",
        "Neon cyberpunk",
        "Watercolor painting",
        "Oil painting masterpiece",
        "Pencil sketch drawing",
        "Anime style"
    )

    val IMAGE_TEMPLATES = listOf(
        ImageTemplate("Portrait", "Editorial portrait in golden hour sunlight, soft bokeh background, 85mm lens, cinematic color grading"),
        ImageTemplate("Abstract Art", "Vibrant abstract painting with bold brushstrokes, flowing organic color waves, modern gallery canvas"),
        ImageTemplate("Landscapes", "Majestic mountain landscape at sunrise, misty valleys, dramatic clouds, serene editorial photography"),
        ImageTemplate("City Skyline", "Modern city skyline at night, warm streetlights reflecting on wet stone, long exposure photography"),
        ImageTemplate("Food", "Artisan sourdough and ceramic espresso cup on warm linen table, overhead morning light, minimalist styling"),
        ImageTemplate("Animals", "Majestic red fox in autumn pine forest, golden morning light, wildlife photography, shallow depth of field"),
        ImageTemplate("Floral", "Macro photograph of dewy garden roses at sunrise, soft blush tones, dreamy editorial bokeh"),
        ImageTemplate("Ocean", "Glass-clear turquoise ocean waves meeting pale sand at twilight, serene minimalist seascape"),
        ImageTemplate("Fantasy", "Sunlit botanical glasshouse floating above misty clouds, painterly concept art, soft pastel light"),
        ImageTemplate("Architecture", "Minimalist concrete and teak courtyard house, clean diagonal shadows, golden hour architectural photo"),
        ImageTemplate("Night Sky", "Milky Way arching over orange Namibian sand dunes, crisp astrophotography, deep indigo sky"),
        ImageTemplate("Fashion", "High-fashion lookbook photo, cream wool coat and tailored trousers against limestone wall, soft daylight"),
        ImageTemplate("Cinematic", "Quiet rainy evening Tokyo alley, warm paper lanterns glowing on damp pavement, subtle 35mm film grain"),
        ImageTemplate("Watercolor", "Soft watercolor painting of a coastal village terrace overlooking the Mediterranean sea, airy paper texture"),
        ImageTemplate("Vintage", "1960s mid-century travel poster illustration, warm terracotta, navy ink, and cream paper palette"),
        ImageTemplate("Forest", "Towering bamboo grove pathway in Kyoto, soft morning mist and filtered emerald sunlight")
    )

    val RANDOM_SEARCH_QUERIES = listOf(
        "japandi interior design",
        "minimalist bedroom decor",
        "mid century modern furniture",
        "abstract risograph poster",
        "kyoto bamboo path",
        "sourdough bread aesthetic",
        "matcha latte ceramic bowl",
        "old money linen outfits",
        "winter wool coat styling",
        "film photography grain",
        "norway fjords sunrise",
        "quiet luxury wardrobe",
        "cozy reading nook",
        "botanical illustration print",
        "streetwear techwear look",
        "emerald chrome nail art",
        "cyberpunk tokyo neon",
        "golden hour portrait",
        "ceramic studio flatlay",
        "scandinavian loft light"
    )

    val INITIAL_PINS: List<DisplayPin> = listOf(
        DisplayPin(
            id = "pin_1",
            title = "Mid-Century Modern Living Space",
            description = "An elegant, sun-drenched architectural living room featuring organic teak furniture, clean lines, large steel-frame windows, and structured plaster walls.",
            imageUrl = "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=85",
            category = "Architecture",
            tags = listOf("architecture", "modern", "interior", "living room", "minimalism"),
            authorName = "Aesthetic Spaces",
            likesCount = 142,
            aspectRatio = 0.78f,
            palette = listOf("#EAE2D3", "#B98A5C", "#2E3538", "#D8CFC0")
        ),
        DisplayPin(
            id = "pin_2",
            title = "Concrete Brutalist Villa in the Woods",
            description = "Raw textured concrete architecture integrated into a lush pine forest with cantilevered ceilings and floor-to-ceiling glass.",
            imageUrl = "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=85",
            category = "Architecture",
            tags = listOf("architecture", "concrete", "brutalism", "forest", "villa"),
            authorName = "Studio Concrete",
            likesCount = 289,
            aspectRatio = 1.05f,
            palette = listOf("#485549", "#B4B1A9", "#242A2E", "#E6D9C3")
        ),
        DisplayPin(
            id = "pin_3",
            title = "Minimalist Japandi Bedroom",
            description = "A harmony of Japanese minimalism and Scandinavian warmth: low wooden bed frame, textured beige linens, and warm morning light.",
            imageUrl = "https://images.unsplash.com/photo-1616594039964-ae9021a400a0?auto=format&fit=crop&w=900&q=85",
            category = "Architecture",
            tags = listOf("interior", "bedroom", "japandi", "minimalism", "wood"),
            authorName = "Zen Designs",
            likesCount = 95,
            aspectRatio = 0.72f,
            palette = listOf("#F2ECE2", "#C9B79C", "#7A6A55", "#3A3531")
        ),
        DisplayPin(
            id = "pin_4",
            title = "Abstract Geometric Risograph Poster",
            description = "Vibrant overlapping shapes printed with risograph texture, bold tones, and Bauhaus-inspired geometry.",
            imageUrl = "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=900&q=85",
            category = "Design & Art",
            tags = listOf("design", "risograph", "art", "bauhaus", "poster"),
            authorName = "Ink & Press",
            likesCount = 412,
            aspectRatio = 0.85f,
            palette = listOf("#354BF5", "#8B5CF6", "#E8E3FF", "#161B33")
        ),
        DisplayPin(
            id = "pin_5",
            title = "Neo-Brutalist Layout Concept",
            description = "High-contrast interface composition with sharp framing, structured rhythm, and editorial grotesque typography.",
            imageUrl = "https://images.unsplash.com/photo-1581291518633-83b4ebd1d83e?auto=format&fit=crop&w=900&q=85",
            category = "Design & Art",
            tags = listOf("design", "ui", "editorial", "typography", "grid"),
            authorName = "NeoStudio",
            likesCount = 178,
            aspectRatio = 1.1f,
            palette = listOf("#F7F5F0", "#122040", "#D32F27", "#7D8597")
        ),
        DisplayPin(
            id = "pin_6",
            title = "Impressionist Floral Canvas Study",
            description = "Soft pastel oil brushstrokes with atmospheric perspective and soothing sage, blush, and cream pigments.",
            imageUrl = "https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&w=900&q=85",
            category = "Design & Art",
            tags = listOf("art", "classical", "painting", "canvas", "aesthetic"),
            authorName = "Art Gallery",
            likesCount = 521,
            aspectRatio = 0.74f,
            palette = listOf("#D98C8C", "#6E8F7B", "#F5ECE3", "#2E3A40")
        ),
        DisplayPin(
            id = "pin_7",
            title = "Dramatic Fjords of Norway at Sunrise",
            description = "Glassy blue waters winding deep into snow-capped cliffs as golden morning mist rises through the valley.",
            imageUrl = "https://images.unsplash.com/photo-1527004013197-933c4bb611b3?auto=format&fit=crop&w=900&q=85",
            category = "Travel & Nature",
            tags = listOf("travel", "nature", "norway", "mountains", "sunrise"),
            authorName = "Wanderer Collective",
            likesCount = 610,
            aspectRatio = 0.9f,
            palette = listOf("#234E70", "#9AB7C8", "#E9D9C2", "#1A2B36")
        ),
        DisplayPin(
            id = "pin_8",
            title = "Secret Bamboo Grove Path in Kyoto",
            description = "Towering luminous emerald bamboo flanking a quiet stone walkway as filtered daylight illuminates mossy edges.",
            imageUrl = "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=900&q=85",
            category = "Travel & Nature",
            tags = listOf("travel", "japan", "kyoto", "bamboo", "street"),
            authorName = "Journey East",
            likesCount = 384,
            aspectRatio = 0.68f,
            palette = listOf("#1B2D48", "#D94F3D", "#E8D5B7", "#3D5B70")
        ),
        DisplayPin(
            id = "pin_9",
            title = "Luminous Sand Dunes of Namibia",
            description = "Sculpted terracotta ridges meeting deep twilight shadows across the serene expanse of Sossusvlei.",
            imageUrl = "https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?auto=format&fit=crop&w=900&q=85",
            category = "Travel & Nature",
            tags = listOf("travel", "desert", "namibia", "dunes", "landscape"),
            authorName = "Astro Travel",
            likesCount = 477,
            aspectRatio = 0.8f,
            palette = listOf("#C97B4B", "#4F3B2E", "#E6C7A3", "#222E3C")
        ),
        DisplayPin(
            id = "pin_10",
            title = "Hand-Brewed Espresso & Morning Foam",
            description = "Ceramic cup holding freshly pulled espresso with silky micro-foam art on warm café wood.",
            imageUrl = "https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&w=900&q=85",
            category = "Food & Coffee",
            tags = listOf("coffee", "espresso", "latte", "morning", "artisan"),
            authorName = "Slow Coffee Club",
            likesCount = 228,
            aspectRatio = 0.92f,
            palette = listOf("#6B4226", "#E7D5C0", "#2E221D", "#C89B7B")
        ),
        DisplayPin(
            id = "pin_11",
            title = "Handmade Matcha Whisking Ritual",
            description = "Vibrant ceremonial matcha whisked with bamboo chasen inside a speckled clay bowl.",
            imageUrl = "https://images.unsplash.com/photo-1536256263959-770b48d82b0a?auto=format&fit=crop&w=900&q=85",
            category = "Food & Coffee",
            tags = listOf("matcha", "tea", "japan", "ceramic", "calm"),
            authorName = "Tea & Clay",
            likesCount = 165,
            aspectRatio = 0.75f,
            palette = listOf("#6D8B4E", "#DCE2CC", "#8A8275", "#2E352B")
        ),
        DisplayPin(
            id = "pin_12",
            title = "Artisan Citrus Harvest Bowl",
            description = "Fresh seasonal greens, bright citrus segments, and toasted seeds plated on matte stoneware.",
            imageUrl = "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=85",
            category = "Food & Coffee",
            tags = listOf("food", "salad", "recipe", "healthy", "minimal"),
            authorName = "Gourmet Table",
            likesCount = 198,
            aspectRatio = 1.0f,
            palette = listOf("#7FA34D", "#DF6B3B", "#F3EEE4", "#333A2E")
        ),
        DisplayPin(
            id = "pin_13",
            title = "Oversized Wool Coat Tailoring",
            description = "Classic winter layering with structured charcoal wool, soft neutrals, and supple leather boots.",
            imageUrl = "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=900&q=85",
            category = "Style & Outfits",
            tags = listOf("style", "outfit", "coat", "fashion", "winter"),
            authorName = "The Wardrobe Studio",
            likesCount = 399,
            aspectRatio = 0.76f,
            palette = listOf("#2E2C2F", "#C4B5A5", "#D94F3D", "#F4EFEA")
        ),
        DisplayPin(
            id = "pin_14",
            title = "Monochrome Techwear Silhouette",
            description = "Clean modular silhouette balancing sporty utility details with relaxed contemporary lines.",
            imageUrl = "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=900&q=85",
            category = "Style & Outfits",
            tags = listOf("style", "streetwear", "outfit", "fashion", "editorial"),
            authorName = "Urban Gear",
            likesCount = 254,
            aspectRatio = 0.69f,
            palette = listOf("#E8B931", "#202022", "#B5B5B5", "#F8F7F2")
        ),
        DisplayPin(
            id = "pin_15",
            title = "Retro Linen Summer Set",
            description = "Airy cream linen tailoring paired with tortoiseshell eyewear for effortless coastal afternoons.",
            imageUrl = "https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=900&q=85",
            category = "Style & Outfits",
            tags = listOf("style", "linen", "summer", "vintage", "retro"),
            authorName = "August Linen",
            likesCount = 312,
            aspectRatio = 0.73f,
            palette = listOf("#E6D6C2", "#9A6B4C", "#3A312A", "#FAF6F0")
        ),
        DisplayPin(
            id = "pin_16",
            title = "Iridescent Prism Wallpaper",
            description = "Fluid luminous gradients sculpted like translucent glass catching sunset highlights.",
            imageUrl = "https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=900&q=85",
            category = "Wallpapers & Art",
            tags = listOf("wallpaper", "neon", "gradient", "abstract", "art"),
            authorName = "Prism Studio",
            likesCount = 540,
            aspectRatio = 0.7f,
            palette = listOf("#D946EF", "#3B82F6", "#1E1B4B", "#FDE047")
        ),
        DisplayPin(
            id = "pin_17",
            title = "Emerald Marble Nail Study",
            description = "Glossy botanical green manicure with whisper-thin champagne foil accents.",
            imageUrl = "https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=900&q=85",
            category = "Nail Art Ideas",
            tags = listOf("nails", "manicure", "emerald", "minimal", "beauty"),
            authorName = "Nail Atelier",
            likesCount = 268,
            aspectRatio = 0.88f,
            palette = listOf("#235347", "#E6C7B2", "#D4AF37", "#F7F3EE")
        ),
        DisplayPin(
            id = "pin_18",
            title = "Floodlit Stadium Pitch Dusk",
            description = "Evening arena beams slicing through crisp twilight air above vibrant emerald turf.",
            imageUrl = "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=900&q=85",
            category = "Sports & Motion",
            tags = listOf("sports", "football", "stadium", "lights", "arena"),
            authorName = "Pitch Archive",
            likesCount = 415,
            aspectRatio = 1.08f,
            palette = listOf("#1E6B47", "#111B2E", "#F5F1E6", "#4A7FA7")
        ),
        DisplayPin(
            id = "pin_19",
            title = "Neon Skyline Anime Mood",
            description = "Rain-kissed cyberpunk Tokyo rooftop inspired by classic late-night anime cinematography.",
            imageUrl = "https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=900&q=85",
            category = "Icon & Anime",
            tags = listOf("anime", "icon", "tokyo", "neon", "art"),
            authorName = "Sora Takahashi",
            likesCount = 623,
            aspectRatio = 0.72f,
            palette = listOf("#3B2854", "#F472B6", "#60A5FA", "#181825")
        ),
        DisplayPin(
            id = "pin_20",
            title = "Coastal Villa & Sunlit Pool",
            description = "Crisp white stucco terraces spilling onto turquoise water beneath clear Mediterranean skies.",
            imageUrl = "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=900&q=85",
            category = "Architecture",
            tags = listOf("villa", "pool", "coastal", "architecture", "summer"),
            authorName = "Liam Vane",
            likesCount = 342,
            aspectRatio = 1.02f,
            palette = listOf("#3AA6B9", "#F7F4EC", "#36454F", "#A9CBB7")
        ),
        DisplayPin(
            id = "pin_21",
            title = "Warm Scandinavian Skylight Loft",
            description = "Natural timber beams and linen upholstery bathed in generous north-facing daylight.",
            imageUrl = "https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=900&q=85",
            category = "Architecture",
            tags = listOf("scandi", "loft", "light", "interior", "wood"),
            authorName = "Elena Rostova",
            likesCount = 276,
            aspectRatio = 0.84f,
            palette = listOf("#EAE5DC", "#A38262", "#2C302E", "#FFFFFF")
        ),
        DisplayPin(
            id = "pin_22",
            title = "Color Waves Pigment Flow",
            description = "Macro acrylic pour study balancing electric cobalt, warm ochre, and translucent pearl.",
            imageUrl = "https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=900&q=85",
            category = "Design & Art",
            tags = listOf("abstract", "color", "paint", "texture", "wallpaper"),
            authorName = "Craft & Found",
            likesCount = 459,
            aspectRatio = 0.94f,
            palette = listOf("#1D4ED8", "#EC4899", "#F59E0B", "#0F172A")
        ),
        DisplayPin(
            id = "pin_23",
            title = "Obsidian Lake Reflections",
            description = "Mirror-calm alpine water echoing rugged peaks at first golden light.",
            imageUrl = "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=900&q=85",
            category = "Travel & Nature",
            tags = listOf("lake", "mountains", "reflection", "travel", "calm"),
            authorName = "Aesthetic Core",
            likesCount = 588,
            aspectRatio = 0.82f,
            palette = listOf("#1D4E56", "#D9A875", "#93A9B5", "#1F262A")
        ),
        DisplayPin(
            id = "pin_24",
            title = "Holographic Dusk Wallpaper",
            description = "Soft pastel vaporwave geometry designed for calm mobile lockscreens.",
            imageUrl = "https://images.unsplash.com/photo-1620641788421-7a1c342ea42e?auto=format&fit=crop&w=900&q=85",
            category = "Wallpapers & Art",
            tags = listOf("wallpaper", "pastel", "3d", "minimal", "lockscreen"),
            authorName = "Wallpaper Club",
            likesCount = 491,
            aspectRatio = 0.67f,
            palette = listOf("#A78BFA", "#F9A8D4", "#67E8F9", "#1E1B4B")
        ),
        DisplayPin(
            id = "pin_25",
            title = "Morning Cortado Pour",
            description = "Double-walled glass capturing swirling caramel crema against dark roasted walnut.",
            imageUrl = "https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=900&q=85",
            category = "Food & Coffee",
            tags = listOf("coffee", "cafe", "pour", "warm", "morning"),
            authorName = "Slow Coffee Club",
            likesCount = 307,
            aspectRatio = 0.78f,
            palette = listOf("#4A2C2A", "#D4A373", "#FAEDCD", "#231914")
        ),
        DisplayPin(
            id = "pin_26",
            title = "Minimalist Gallery Wall",
            description = "Curated framed prints arranged over warm chalk plaster with quiet sculptural ceramics.",
            imageUrl = "https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=900&q=85",
            category = "Design & Art",
            tags = listOf("gallery", "frames", "minimal", "decor", "art"),
            authorName = "Studio Minimal",
            likesCount = 364,
            aspectRatio = 0.9f,
            palette = listOf("#F5F2EB", "#9E8D7B", "#2B2D2F", "#C8B8A6")
        )
    )

    val REELS_CATALOG: List<ReelItem> = listOf(
        ReelItem(
            id = "reel_1",
            title = "Golden Hour Architecture Walk",
            description = "Warm teak louvers and crisp diagonal concrete shadows catching late afternoon light.",
            imageUrl = "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=85",
            category = "Architecture",
            authorName = "ArchDigest",
            musicTitle = "Soft Focus · Hi Photos Sounds",
            likesCount = 1420,
            commentsCount = 86
        ),
        ReelItem(
            id = "reel_2",
            title = "Golden Hour Linen Lookbook",
            description = "Effortless summer capsule pairing cream linen with warm tortoiseshell accents.",
            imageUrl = "https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=900&q=85",
            category = "Style & Outfits",
            authorName = "StyleDiaries",
            musicTitle = "Golden Hour · Hi Photos Sounds",
            likesCount = 2190,
            commentsCount = 142
        ),
        ReelItem(
            id = "reel_3",
            title = "Midnight Kyoto Lantern Stroll",
            description = "Rain reflections dancing across narrow stone alleys after dusk in Gion.",
            imageUrl = "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=900&q=85",
            category = "Travel & Nature",
            authorName = "NatureVibes",
            musicTitle = "After Dark · Hi Photos Sounds",
            likesCount = 3840,
            commentsCount = 214
        ),
        ReelItem(
            id = "reel_4",
            title = "Ceremonial Matcha Morning",
            description = "Sifting emerald powder and whisking velvet micro-foam in handmade stoneware.",
            imageUrl = "https://images.unsplash.com/photo-1536256263959-770b48d82b0a?auto=format&fit=crop&w=900&q=85",
            category = "Food & Coffee",
            authorName = "CoffeeCrafter",
            musicTitle = "Loft Morning · Hi Photos Sounds",
            likesCount = 980,
            commentsCount = 51
        ),
        ReelItem(
            id = "reel_5",
            title = "Risograph Studio Print Pull",
            description = "Layering cobalt, magenta, and sunlit ochre inks onto textured cotton paper.",
            imageUrl = "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=900&q=85",
            category = "Design & Art",
            authorName = "ArtByHand",
            musicTitle = "Neon Pulse · Hi Photos Sounds",
            likesCount = 1750,
            commentsCount = 119
        ),
        ReelItem(
            id = "reel_6",
            title = "Fjord Sunrise Panorama",
            description = "First light breaking across snow-dusted granite cliffs above mirror-calm water.",
            imageUrl = "https://images.unsplash.com/photo-1527004013197-933c4bb611b3?auto=format&fit=crop&w=900&q=85",
            category = "Travel & Nature",
            authorName = "WandererCollective",
            musicTitle = "Wide Open · Hi Photos Sounds",
            likesCount = 4120,
            commentsCount = 308
        ),
        ReelItem(
            id = "reel_7",
            title = "Holographic Glass Shaders",
            description = "Exploring soft translucent refraction for calm minimal phone lockscreens.",
            imageUrl = "https://images.unsplash.com/photo-1620641788421-7a1c342ea42e?auto=format&fit=crop&w=900&q=85",
            category = "Wallpapers & Art",
            authorName = "WallpaperClub",
            musicTitle = "Calm Sea · Hi Photos Sounds",
            likesCount = 2640,
            commentsCount = 165
        )
    )

    val NOVELS_CATALOG: List<NovelItem> = listOf(
        NovelItem(
            id = "novel_1",
            title = "The Paper Architect",
            author = "Mina Solis",
            coverUrl = "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=600&q=80",
            synopsis = "In a coastal city built around forgotten courtyards, an apprentice draftsman discovers a sketchbook whose floor plans quietly reshape the neighborhood overnight.",
            rating = "4.8",
            genres = listOf("Design Fiction", "Mystery"),
            status = "Ongoing",
            chapters = listOf(
                NovelChapter(
                    1,
                    "Chapter 1 · Linen & Ink",
                    "The morning light always arrived at the studio in neat diagonal strips, sliding past the brass drafting lamp before settling on the linen-bound folio left by the previous tenant.\n\nNo one knew why the east window faced an alley of cedar trees instead of the harbor, yet every drawing inside the folio opened onto water. On the first page, written in steady navy ink, stood a single instruction: Measure the shadows before you draw the wall.\n\nBy noon, Mina had traced three rooms onto warm cotton paper. When she stepped outside for espresso, the blank brick wall across the courtyard had sprouted a narrow arched doorway painted the exact shade of her sketchbook cover."
                ),
                NovelChapter(
                    2,
                    "Chapter 2 · The Courtyard Key",
                    "Behind the arch lay a quiet gravel terrace smelling of damp cypress and roasted coffee. A single wooden bench waited beneath an olive branch.\n\nPinned to the plaster wall was a polaroid taken from the exact angle she had sketched two hours earlier—except the sky in the photograph glowed deep violet twilight. On the back, someone had penciled a room number and tomorrow's date."
                )
            )
        ),
        NovelItem(
            id = "novel_2",
            title = "Postcards from Platform Nine",
            author = "Kenji Harada",
            coverUrl = "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=600&q=80",
            synopsis = "Every rainy Tuesday, a film photographer finds an undeveloped roll of 35mm film in a Kyoto coffee shop—each frame capturing a city she has never visited yet vividly remembers.",
            rating = "4.9",
            genres = listOf("Slice of Life", "Travel"),
            status = "Completed",
            chapters = listOf(
                NovelChapter(
                    1,
                    "Chapter 1 · Rain on Cedar",
                    "The cafébell chimed softly as rain beaded down the glass. Beside the hand-pour kettle sat a small brass canister labeled simply: Exposure 12.\n\nHarada developed the strip himself after closing. Frame twelve showed a narrow bamboo lane glowing amber in fog, with a bicycle leaning beside a crimson mailbox. At the bottom corner, barely visible in the grain, stood his own handwriting."
                ),
                NovelChapter(
                    2,
                    "Chapter 2 · Morning Light",
                    "The next train south left at six-forty. Carrying only a canvas tote and a half-charged camera, he watched terraced valleys dissolve into mist—certain that the thirteenth frame was waiting somewhere beyond the tunnel."
                )
            )
        ),
        NovelItem(
            id = "novel_3",
            title = "Palette of Salt & Glass",
            author = "Célia Dupont",
            coverUrl = "https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&w=600&q=80",
            synopsis = "Two rival color archivists spend a quiet autumn cataloging pigments from a century-old Mediterranean villa while uncovering the letters hidden behind its faded frescoes.",
            rating = "4.7",
            genres = listOf("Art History", "Warm Drama"),
            status = "Ongoing",
            chapters = listOf(
                NovelChapter(
                    1,
                    "Chapter 1 · Ochre & Sea Salt",
                    "Pigments remember humidity better than paper does. Scrape a fingernail across a sunlit lime wall and you can hear the summer wind of 1924.\n\nCélia laid her ceramic palette across the trestle table and matched the fading doorway blue to a swatch torn from an old sailing ledger. Three doors down the hall, the rival archivist had already found the rest of the map."
                )
            )
        ),
        NovelItem(
            id = "novel_4",
            title = "Midnight Color Lab",
            author = "Atlas Vance",
            coverUrl = "https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=600&q=80",
            synopsis = "After hours in a neon-lit Tokyo print shop, a graphic designer discovers a risograph drum that prints memories instead of vector gradients.",
            rating = "4.6",
            genres = listOf("Sci-Fi", "Design"),
            status = "Ongoing",
            chapters = listOf(
                NovelChapter(
                    1,
                    "Chapter 1 · Fluorescent Cyan",
                    "At 2:14 a.m., the risograph hummed without a cable plugged in. Sheet after sheet slipped neatly into the output tray, shimmering in ultraviolet cyan and warm rose.\n\nEvery poster looked like a place Atlas had dreamt once and forgotten before breakfast—complete with street coordinates in crisp monospace along the lower margin."
                )
            )
        )
    )

    fun generateMorePins(category: String, offset: Int, count: Int = 10): List<DisplayPin> {
        val pool = if (category == "All") {
            INITIAL_PINS
        } else {
            val filtered = INITIAL_PINS.filter {
                it.category.equals(category, ignoreCase = true)
            }
            if (filtered.isNotEmpty()) filtered else INITIAL_PINS
        }
        return (0 until count).map { i ->
            val base = pool[(offset + i) % pool.size]
            val vol = ((offset + i) / pool.size) + 2
            base.copy(
                id = "inf_${base.id}_${offset + i}",
                title = "${base.title} · Vol. $vol",
                likesCount = base.likesCount + ((offset + i) * 7 % 180),
                aspectRatio = listOf(0.68f, 0.78f, 0.88f, 0.96f, 1.06f)[(offset + i) % 5]
            )
        }
    }
}
