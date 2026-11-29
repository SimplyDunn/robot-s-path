import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { generateResponse, GatewayError } from 'npm:@lovable.dev/ai-gateway';

const Body = z.object({ image: z.string().startsWith('data:image/').max(8_000_000) });
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const colorEnum = { type: 'string', enum: ['red', 'blue', 'green', 'yellow'] };
const schema = {
  type: 'object', additionalProperties: false, required: ['targets', 'robots'],
  properties: {
    targets: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['x', 'y', 'color', 'symbol'],
        properties: {
          x: { type: 'integer' }, y: { type: 'integer' },
          color: { type: 'string', enum: ['red', 'blue', 'green', 'yellow', 'multi'] },
          symbol: { type: 'string', enum: ['circle', 'triangle', 'square', 'star', 'vortex'] },
        },
      },
    },
    robots: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['x', 'y', 'color'],
        properties: { x: { type: 'integer' }, y: { type: 'integer' }, color: colorEnum },
      },
    },
  },
};

const PROMPT = `This is a photo of a Ricochet Robots board: a 16x16 grid of squares made of four 8x8 quadrants, with a 2x2 block in the middle.
Treat the board as seen in the photo. Column x goes 0 (left) to 15 (right), row y goes 0 (top) to 15 (bottom). Count squares carefully along the edges.
List every printed target symbol: its square, colour, and shape. Shapes: circle (round ball or ringed planet), triangle, square (or gear/square shape), star (4 or 6 or 8 pointed star or hexagon), vortex (the single multicolour swirl, colour "multi").
List every robot piece standing on the board with its square and colour (red, blue, green, yellow; ignore grey/silver pieces).`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'Send a photo of the board.' }, 400);
  try {
    const res = await generateResponse({
      model: 'openai/gpt-6.1-sol',
      input: [{ role: 'user', content: [
        { type: 'input_text', text: PROMPT },
        { type: 'input_image', image_url: parsed.data.image, detail: 'high' },
      ] }],
      text: { format: { type: 'json_schema', name: 'board_scan', schema, strict: true } },
    });
    let text = '';
    for (const item of res.output ?? []) {
      if (item.type === 'message') for (const c of item.content) if (c.type === 'output_text') text += c.text;
    }
    return json(JSON.parse(text));
  } catch (e) {
    console.error(e);
    if (e instanceof GatewayError && e.httpStatus === 429) return json({ error: 'Too many scans right now. Try again in a minute.' }, 429);
    if (e instanceof GatewayError && e.httpStatus === 402) return json({ error: 'AI credits have run out.' }, 402);
    return json({ error: 'Could not read the photo. Try again with a clearer, top-down shot.' }, 500);
  }
});
