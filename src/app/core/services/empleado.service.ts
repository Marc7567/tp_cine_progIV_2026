import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service.js';
import { ActividadService } from './services-admin/actividad.service.js';

@Injectable({
    providedIn: 'root',
})
export class EmpleadoService {
    private readonly supabase = inject(SupabaseService).client;
    private readonly actividadService = inject(ActividadService);

    async obtenerCompraPorCodigo(codigoQr: string): Promise<any | null> {
        const codigo = codigoQr.trim();

        if (!codigo) {
            return null;
        }

        const { data, error } = await this.supabase
            .from('compras')
            .select(`
                id_compra,
                id_usuario,
                fecha_compra,
                subtotal,
                descuento,
                credito_utilizado,
                total,
                medio_pago,
                estado,
                codigo_qr,
                codigo_usu,
                datos_comprador (
                    id_compra,
                    nombre,
                    apellido,
                    dni,
                    email
                ),
                usuarios (
                    id_usuario,
                    nombre,
                    apellido,
                    fecha_nacimiento,
                    email,
                    credito,
                    puntos,
                    primera_compra,
                    creado_en,
                    rol,
                    canjes (
                        id_canje,
                        puntos_utilizados,
                        fecha,
                        estado,
                        reclamado,
                        recompensas (
                            id_recompensa,
                            nombre,
                            descripcion,
                            tipo,
                            valor,
                            costo_puntos,
                            activa
                        )
                    )
                ),
                entradas (
                    id_entrada,
                    id_funcion,
                    id_butaca,
                    precio,
                    codigo_qr,
                    utilizada,
                    fecha_uso,
                    butacas (
                        id_butaca,
                        fila,
                        columna,
                        tipo,
                        precio_extra
                    ),
                    funciones (
                        id_funcion,
                        id_pelicula,
                        id_sala,
                        fecha,
                        hora_inicio,
                        hora_fin,
                        modalidad,
                        idioma,
                        precio_base,
                        precio_preventa,
                        activa,
                        peliculas (
                            id_pelicula,
                            titulo,
                            imagen,
                            sinopsis,
                            duracion_minutos,
                            fecha_estreno,
                            edad_minima
                        )
                    )
                ),
                detalle_compra (
                    id_detalle,
                    id_compra,
                    id_producto,
                    id_combo,
                    cantidad,
                    precio_unitario,
                    subtotal,
                    productos (
                        id_producto,
                        nombre,
                        descripcion,
                        categoria
                    ),
                    combos (
                        id_combo,
                        nombre,
                        descripcion,
                        precio,
                        cantidad_entradas,
                        imagen,
                        activo
                    )
                )
            `)
            .eq('codigo_qr', codigo)
            .eq('estado', 'confirmada')
            .maybeSingle();

        if (error || !data) {
            console.error('Error al obtener compra:', error);
            return null;
        }

        await this.actividadService.registrar(
            'consulta_compra',
            `Se consulto la compra ${data.id_compra} mediante su codigo QR.`,
        );

        console.log('Compra obtenida:', data);
        console.log('Usuario de la compra:', data.usuarios);

        const usuario = data.usuarios as any;
        console.log('Canjes del usuario:', usuario?.canjes);

        return data;
    }

    async CompraUtilizada(idCompra: number): Promise<boolean> {
        const { data, error } = await this.supabase
            .from('compras')
            .update({ codigo_usu: true })
            .eq('id_compra', idCompra)
            .eq('codigo_usu', false)
            .select('id_compra, codigo_usu')
            .maybeSingle();

        if (error || !data) {
            console.error('Error al utilizar la compra:', error);
            return false;
        }

        const { error: errorEntrada } = await this.supabase
            .from('entradas')
            .update({
                utilizada: true,
                fecha_uso: new Date().toISOString(),
            })
            .eq('id_compra', idCompra)
            .eq('utilizada', false);

        if (errorEntrada) {
            console.error('Error al utilizar las entradas:', errorEntrada);
            return false;
        }

        await this.actividadService.registrar(
            'validacion_entrada',
            `Se validaron las entradas de la compra ${idCompra}.`,
        );

        return true;
    }

    async ReclamarCanjes(idCanje: number): Promise<boolean> {
        const { data, error } = await this.supabase
            .from('canjes')
            .update({ reclamado: true })
            .eq('id_canje', idCanje)
            .eq('reclamado', false)
            .select('id_canje, reclamado')
            .maybeSingle();

        if (error || !data) {
            console.error('Error al reclamar el canje:', error);
            return false;
        }

        await this.actividadService.registrar(
            'reclamo_canje',
            `Se reclamo el canje ${idCanje}.`,
        );

        return true;
    }
}
