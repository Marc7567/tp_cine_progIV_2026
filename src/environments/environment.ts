export const environment = {
  // production: indica si la aplicación está en desarollo o en produccion.
  production: false,

  // Clave publica VAPID para notificaciones push. Configurar al habilitar Web Push.
  vapidPublicKey: '',

  // confuguracione para conectarse a supabase
  supabase: {
    url: 'https://unursbovuxtkndczboou.supabase.co', 
    publicKey: 'sb_publishable_n-kAAahUdKe4f7AiekZQOQ_GTAqMsF3'
  }
};
