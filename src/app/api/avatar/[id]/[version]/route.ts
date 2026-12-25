import { createServerSupabase } from '../../../../../../lib/supabaseServer';

// Niente SVG: può contenere script.
const PICTURE = /^data:(image\/(?:jpeg|png|webp|gif|avif));base64,([A-Za-z0-9+/=]+)$/;

/**
 * La foto di un profilo. La versione nell'indirizzo cambia con la foto, quindi
 * la risposta può restare in cache per sempre; chi non la conosce riceve 404.
 */
export const GET = async (
  req: Request,
  { params }: { params: Promise<{ id: string; version: string }> },
) => {
  const { id, version } = await params;
  if (!/^\d{1,9}$/.test(id) || !/^[0-9a-f]{16}$/.test(version)) {
    return new Response(null, { status: 404 });
  }

  const { data, error } = await createServerSupabase(req).rpc('get_avatar', {
    target_user_id: Number(id),
    picture_version: version,
  });
  if (error) {
    console.error('Unable to load a profile picture:', error.message);
    return new Response(null, { status: 502 });
  }
  const picture = PICTURE.exec(data ?? '');
  if (!picture) return new Response(null, { status: 404 });

  return new Response(Buffer.from(picture[2], 'base64'), {
    headers: {
      'Content-Type': picture[1],
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
};
