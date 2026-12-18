const PLAYLIST_URL =
  "https://raw.githubusercontent.com/vijay0157/movies-playlist/main/playlist.m3u";

function parseM3u(text) {
  const lines = text.split(/\r?\n/);
  const movies = [];
  let current = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith("#EXTINF:")) {
      const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
      const groupMatch = line.match(/group-title="([^"]*)"/i);
      const commaIdx = line.indexOf(",");
      const title = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : "Untitled";
      current = {
        id: movies.length + 1,
        title,
        logo: logoMatch ? logoMatch[1] : "",
        group: groupMatch ? groupMatch[1] : "",
        url: "",
      };
    } else if (!line.startsWith("#") && current) {
      current.url = line.split("|")[0].trim();
      movies.push(current);
      current = null;
    }
  }
  return movies;
}

export async function onRequestGet() {
  try {
    const res = await fetch(PLAYLIST_URL, {
      cf: { cacheTtl: 300, cacheEverything: true },
      headers: { "User-Agent": "Cloudflare-Pages-Movies" },
    });
    if (!res.ok) {
      return Response.json(
        { error: `Failed to fetch playlist (HTTP ${res.status})` },
        { status: 502 }
      );
    }
    const text = await res.text();
    const movies = parseM3u(text);
    return Response.json(
      { count: movies.length, movies },
      {
        headers: {
          "Cache-Control": "public, max-age=180",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  } catch (err) {
    return Response.json({ error: err.message || "Playlist error" }, { status: 500 });
  }
}
