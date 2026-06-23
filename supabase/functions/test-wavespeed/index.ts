import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

serve(async (req) => {
  const apiKey = Deno.env.get('WAVESPEED_API_KEY');
  
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "Missing key" }), { status: 500 })
  }

  try {
    const url = new URL(req.url);
    const path = url.searchParams.get("path") || "/api/v3/models";
    
    const res = await fetch(`https://api.wavespeed.ai${path}`, {
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      }
    });

    const data = await res.json();
    return new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
})
