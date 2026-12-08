// Función "leer-foto" de Supabase (Edge Function).
// Recibe una foto (surtidor o cuadro) y devuelve los números leídos con Gemini.
// Secretos necesarios en Supabase > Edge Functions > Secrets:
//   GEMINI_API_KEY  (obligatorio)
//   GEMINI_MODEL    (opcional, por defecto gemini-3.5-flash)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const PROMPTS: Record<string, string> = {
  surtidor:
    'Foto de la pantalla de un surtidor de una gasolinera (normalmente en España). ' +
    'Lee el volumen repostado en litros, el precio por litro en euros y el importe total en euros. ' +
    'Los decimales pueden ir con coma. Devuelve números (punto decimal). Si un valor no se ve con claridad, devuelve null.',
  cuadro:
    'Foto del cuadro de instrumentos de un coche. Lee el cuentakilómetros TOTAL (odómetro, a veces marcado ODO o TOTAL), ' +
    'en km y sin decimales. No lo confundas con el parcial (TRIP, A, B), que suele tener un decimal y es mucho menor. ' +
    'Si también se ve el parcial, devuélvelo en km_parcial. Si un valor no se ve con claridad, devuelve null.',
};

const SCHEMAS: Record<string, unknown> = {
  surtidor: {
    type: 'OBJECT',
    properties: {
      litros: { type: 'NUMBER', nullable: true },
      precio_litro: { type: 'NUMBER', nullable: true },
      total: { type: 'NUMBER', nullable: true },
    },
    required: ['litros', 'precio_litro', 'total'],
  },
  cuadro: {
    type: 'OBJECT',
    properties: {
      km_totales: { type: 'INTEGER', nullable: true },
      km_parcial: { type: 'NUMBER', nullable: true },
    },
    required: ['km_totales'],
  },
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  try {
    // 1) Solo miembros de la familia pueden usarla
    const auth = req.headers.get('Authorization') ?? '';
    const apikey = req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const base = Deno.env.get('SUPABASE_URL');
    const chk = await fetch(`${base}/rest/v1/rpc/es_miembro`, {
      method: 'POST',
      headers: { Authorization: auth, apikey, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!chk.ok || (await chk.json()) !== true) return json({ error: 'No autorizado' }, 401);

    // 2) Datos de entrada
    const { imagen, tipo } = await req.json();
    if (!PROMPTS[tipo] || typeof imagen !== 'string' || imagen.length < 100) {
      return json({ error: 'Petición incorrecta' }, 400);
    }
    if (imagen.length > 8_000_000) return json({ error: 'Imagen demasiado grande' }, 413);

    const key = Deno.env.get('GEMINI_API_KEY');
    if (!key) return json({ error: 'Falta el secreto GEMINI_API_KEY' }, 500);
    const model = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash';

    // 3) Llamada a Gemini
    const g = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPTS[tipo] }, { inline_data: { mime_type: 'image/jpeg', data: imagen } }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMAS[tipo], temperature: 0 },
      }),
    });
    if (!g.ok) {
      const detalle = await g.text();
      console.error('Gemini', g.status, detalle);
      return json({ error: `Gemini respondió ${g.status}` }, 502);
    }
    const data = await g.json();
    const texto = data?.candidates?.[0]?.content?.parts?.find((p: { text?: string }) => p.text)?.text ?? '{}';
    return json(JSON.parse(texto));
  } catch (e) {
    console.error(e);
    return json({ error: 'Error leyendo la foto' }, 500);
  }
});
