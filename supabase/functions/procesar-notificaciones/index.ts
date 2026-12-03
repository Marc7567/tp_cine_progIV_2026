// Edge Function para ejecutar cada minuto con Supabase Cron o un scheduler externo.
// Secrets requeridos: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET.
// Opcionales para email: RESEND_API_KEY, EMAIL_FROM.
// Opcionales para Web Push: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const cronSecret = Deno.env.get('CRON_SECRET') ?? '';
const resendKey = Deno.env.get('RESEND_API_KEY') ?? '';
const emailFrom = Deno.env.get('EMAIL_FROM') ?? 'Cine <notificaciones@example.com>';
const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:soporte@example.com';
const appUrl = (Deno.env.get('APP_URL') ?? '').replace(/\/$/, '');
const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

if (vapidPublic && vapidPrivate) {
  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response('Metodo no permitido', { status: 405 });
  if (!cronSecret || request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return new Response('No autorizado', { status: 401 });
  }
  if (!supabaseUrl || !serviceKey) return Response.json({ error: 'Falta configuracion de Supabase.' }, { status: 500 });

  const resultadoEspera = await db.rpc('procesar_lista_espera_expirada');
  if (resultadoEspera.error) console.error('No se pudo procesar la expiracion de ofertas:', resultadoEspera.error.message);

  // Consultar solo los canales que tienen proveedor configurado evita que avisos
  // pendientes por falta de credenciales bloqueen las notificaciones mas nuevas.
  const canalesConfigurados = [
    ...(resendKey ? ['canal_email_pendiente.eq.true'] : []),
    ...(vapidPublic && vapidPrivate ? ['canal_push_pendiente.eq.true'] : []),
  ];
  if (canalesConfigurados.length === 0) {
    return Response.json({
      ofertasExpiradasProcesadas: resultadoEspera.data ?? 0,
      emailsEnviados: 0,
      pushesEnviados: 0,
      errores: 0,
      advertencia: 'Configura RESEND_API_KEY o VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY para procesar notificaciones.',
    });
  }

  const { data: notificaciones, error } = await db
    .from('notificaciones_cine')
    .select('id_notificacion,id_usuario,email_destino,tipo,titulo,mensaje,datos,canal_email_pendiente,canal_push_pendiente')
    .or(canalesConfigurados.join(','))
    .order('creada_en', { ascending: true })
    .limit(100);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  let emailsEnviados = 0;
  let pushesEnviados = 0;
  let errores = 0;

  for (const n of notificaciones ?? []) {
    if (n.canal_email_pendiente && n.email_destino && resendKey) {
      try {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { authorization: `Bearer ${resendKey}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            from: emailFrom,
            to: [n.email_destino],
            subject: n.titulo,
            text: (() => {
              const datos = (n.datos ?? {}) as Record<string, unknown>;
              const lineas = [n.mensaje];
              if (typeof datos['codigo_credito'] === 'string' && datos['codigo_credito']) {
                lineas.push(`Codigo de credito para usar en una nueva compra: ${datos['codigo_credito']}`);
              }
              if (typeof datos['credito'] === 'number' || typeof datos['credito'] === 'string') {
                lineas.push(`Credito acreditado: $${datos['credito']}`);
              }
              const idPelicula = Number(datos['id_pelicula']);
              if (n.tipo === 'funcion_cancelada' && Number.isSafeInteger(idPelicula) && idPelicula > 0) {
                lineas.push(appUrl
                  ? `Podes elegir otra funcion de la misma pelicula aqui: ${appUrl}/pelicula/${idPelicula}`
                  : `Ingresa al sitio del cine y busca otra funcion de la misma pelicula (ID ${idPelicula}).`);
              }
              lineas.push('', 'Este aviso fue generado por el sistema de venta de entradas del cine.');
              return lineas.join('\n');
            })(),
          }),
        });
        if (!response.ok) throw new Error(`Resend devolvio ${response.status}: ${await response.text()}`);
        await db.from('notificaciones_cine').update({ canal_email_pendiente: false, enviada_en: new Date().toISOString() }).eq('id_notificacion', n.id_notificacion);
        emailsEnviados++;
      } catch (e) {
        errores++;
        console.error('No se pudo enviar email de notificacion', n.id_notificacion, e);
      }
    }

    if (n.canal_push_pendiente && vapidPublic && vapidPrivate) {
      try {
        if (n.id_usuario) {
          const { data: suscripciones, error: errorSuscripciones } = await db
            .from('suscripciones_push')
            .select('id_suscripcion,endpoint,p256dh,auth')
            .eq('id_usuario', n.id_usuario)
            .eq('activa', true);
          if (errorSuscripciones) throw errorSuscripciones;
          for (const suscripcion of suscripciones ?? []) {
            try {
              await webpush.sendNotification({
                endpoint: suscripcion.endpoint,
                keys: { p256dh: suscripcion.p256dh, auth: suscripcion.auth },
              }, JSON.stringify({ title: n.titulo, body: n.mensaje, data: n.datos, tag: `cine-${n.id_notificacion}` }));
              pushesEnviados++;
            } catch (pushError) {
              console.error('Error al enviar push:', pushError);
              const statusCode = typeof pushError === 'object' && pushError !== null && 'statusCode' in pushError
                ? Number((pushError as { statusCode: unknown }).statusCode) : 0;
              if (statusCode === 404 || statusCode === 410) {
                await db.from('suscripciones_push').update({ activa: false }).eq('id_suscripcion', suscripcion.id_suscripcion);
              } else {
                errores++;
              }
            }
          }
        }
        // Evita volver a intentar indefinidamente una notificacion sin suscripcion o sin VAPID.
        await db.from('notificaciones_cine').update({ canal_push_pendiente: false }).eq('id_notificacion', n.id_notificacion);
      } catch (e) {
        errores++;
        console.error('No se pudo procesar push para notificacion', n.id_notificacion, e);
      }
    }
  }

  return Response.json({
    ofertasExpiradasProcesadas: resultadoEspera.data ?? 0,
    emailsEnviados,
    pushesEnviados,
    errores,
    advertencia: !resendKey ? 'Email pendiente: configurar RESEND_API_KEY para enviar correos.' : undefined,
  });
});
