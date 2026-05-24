export interface SearchPinsOptions {
  limit?: number;
  bookmark?: string;
  filter?: string;
}

export async function searchPins(query: string, options?: SearchPinsOptions) {
  if (!query) throw new Error("No query specified");

  const limit = options?.limit || 16;
  const bookmark = options?.bookmark || "";

  const params = {
    source_url: `/search/pins/?q=${encodeURIComponent(query)}&rs=typed`,
    data: {
      options: {
        article: "",
        appliedProductFilters: "---",
        price_max: null,
        price_min: null,
        query: query,
        scope: "pins",
        auto_correction_disabled: "",
        top_pin_id: "",
        filters: "",
        page_size: limit,
        bookmarks: bookmark ? [bookmark] : [],
      },
      context: {},
    },
  };

  const url = `https://pinterest.com/resource/BaseSearchResource/get/?source_url=${encodeURIComponent(
    params.source_url
  )}&data=${encodeURIComponent(JSON.stringify(params.data))}`;

  const headers = {
    "x-pinterest-pws-handler": "www/ideas/[interest]/[id].js",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "application/json, text/javascript, */*; q=0.01",
    "Accept-Language": "en-US,en;q=0.9",
  };

  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Failed to fetch from Pinterest: ${response.statusText}`);
  }

  const data = await response.json();
  const root = data?.resource_response;
  const results = root?.data?.results || [];
  const nextBookmark = data?.resource?.options?.bookmarks?.[0] || "";

  const array = results.map((item: any) => {
    const imageURL = item.images?.orig?.url || item.images?.original?.url || "";
    const title = item.title || item.grid_title || "";
    const id = item.id || "";
    const date = item.created_at || "";
    const type = item.type || "";
    const pinner = item.pinner || {};
    const description = item.description || "";
    const link = item.link || "";

    return {
      id,
      title,
      description,
      pinner: {
        id: pinner.id,
        username: pinner.username,
        fullName: pinner.full_name,
        avatarURL: pinner.image_medium_url,
        followers: pinner.follower_count,
      },
      date: {
        formatted: date ? new Date(date).toISOString().split("T")[0] : "",
        initial: date,
      },
      type,
      imageURL,
      link,
    };
  });

  return {
    bookmark: nextBookmark,
    response: array,
  };
}
