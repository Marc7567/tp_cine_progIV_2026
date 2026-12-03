import { Injectable, signal, inject } from '@angular/core';
import { CompraActual, ProductoComprado, ComboComprado } from '../models/compras.interface.js';
import { SupabaseService } from './supabase.service.js';
import { AuthService } from './auth.service.js';

@Injectable({ providedIn: 'root' })
export class CompraService {
    private readonly supabase = inject(SupabaseService).client;
    private readonly authService = inject(AuthService);
    private readonly compraSignal = signal<CompraActual | null>(null);
    private readonly creditoUtilizadoSignal = signal(0);

    compra = this.compraSignal.asReadonly();
    creditoUtilizado = this.creditoUtilizadoSignal.asReadonly();

    guardarCompra(datos: {
        funcion: any;
        pelicula: any;
        butaca: any;
        butacas?: any[];
        comprador: {
            nombre: string;
            apellido: string;
            dni: string;
            email: string;
            fechaNacimiento?: string;
            adultoAcompanante?: boolean;
        };
        productos: ProductoComprado[];
        combos: ComboComprado[];
        totalCandyBar: number;
        totalCompra: number;
        codigoCupon?: string;
    }): void {
        const codigoCompra = `QR-${crypto.randomUUID()}`;
        const butacas = datos.butacas?.length ? datos.butacas : [datos.butaca];

        this.compraSignal.set({
            funcion: datos.funcion,
            pelicula: datos.pelicula,
            butaca: butacas[0],
            butacas,
            comprador: {
                nombre: datos.comprador.nombre,
                apellido: datos.comprador.apellido,
                dni: datos.comprador.dni,
                email: datos.comprador.email,
                fechaNacimiento: datos.comprador.fechaNacimiento ?? '',
                adultoAcompanante: datos.comprador.adultoAcompanante ?? false,
            },
            productos: datos.productos,
            combos: datos.combos,
            totalCandyBar: datos.totalCandyBar,
            totalCompra: datos.totalCompra,
            codigoCompra,
            codigoCupon: datos.codigoCupon?.trim().toUpperCase() || null,
            pagoRealizado: false,
        });
        this.creditoUtilizadoSignal.set(0);
    }

    // Devuelve credito para un cliente registrado o credito de una compra anonima
    // identificado por correo y codigo de credito entregado al cancelar una funcion.
    async obtenerCreditoDisponible(email?: string, codigoCredito?: string): Promise<number> {
        const { data: { user }, error: authError } = await this.supabase.auth.getUser();
        
        if (!authError && user) {
            const { data, error } = await this.supabase
                .from('usuarios')
                .select('credito, rol')
                .eq('id_usuario', user.id)
                .single();
            if (error || !data || data.rol !== 'cliente') return 0;

            return Math.max(Number(data.credito ?? 0), 0);
        }

        if (!email?.trim() || !codigoCredito?.trim()) return 0;

        const { data, error } = await this.supabase.rpc('obtener_credito_comprador', {
            p_email: email.trim().toLowerCase(),
            p_codigo_credito: codigoCredito.trim(),
        });

        if (error) throw new Error('No se pudo consultar el credito: ' + error.message);
        
        return Math.max(Number(data ?? 0), 0);
    }

    async registrarCompra(creditoUtilizado: number = 0, codigoCredito?: string): Promise<boolean> {
        const compraActual = this.compraSignal();
        if (!compraActual) return false;

        const productos = compraActual.productos.map(item => ({
            id_producto: item.producto.id_producto,
            cantidad: item.cantidad
        }));
        const combos = compraActual.combos.map(item => ({
            id_combo: item.combo.id_combo,
            cantidad: item.cantidad
        }));

        const { data: { user } } = await this.supabase.auth.getUser();

        const credito = Number(creditoUtilizado);
        const medioPago = credito <= 0
            ? 'tarjeta'
            : (credito >= Number(compraActual.totalCompra) ? 'credito' : 'tarjeta + credito');

        const { data, error } = await this.supabase.rpc('registrar_compra_multiple', {
            p_id_usuario: user?.id ?? null,
            p_id_funcion: compraActual.funcion.id_funcion,
            p_ids_butacas: compraActual.butacas.map(b => Number(b.id_butaca)),
            p_medio_pago: medioPago,
            p_codigo_qr: compraActual.codigoCompra,
            p_productos: productos,
            p_combos: combos,
            p_credito_utilizado: credito,
            p_codigo_cupon: compraActual.codigoCupon ?? null,
            p_email_comprador: compraActual.comprador.email,
            p_fecha_nacimiento: compraActual.comprador.fechaNacimiento || null,
            p_adulto_acompanante: compraActual.comprador.adultoAcompanante,
            p_nombre_comprador: compraActual.comprador.nombre,
            p_apellido_comprador: compraActual.comprador.apellido,
            p_dni_comprador: compraActual.comprador.dni,
            p_codigo_credito: codigoCredito?.trim() || null,
        });

        if (error) {
            console.error('Error de registrar_compra_multiple:', error);
            throw new Error(this.traducirErrorCompra(error.message));
        }

        const fila = Array.isArray(data) ? data[0] : data;

        if (!fila || !('id_compra' in fila)) return false;

        this.creditoUtilizadoSignal.set(Number(fila.credito_utilizado ?? 0));
        this.compraSignal.set({
            ...compraActual,
            // Conservamos el total de la compra antes del credito; el credito se muestra por separado en el comprobante.
            totalCompra: compraActual.totalCompra,
            pagoRealizado: true,
        });
        return true;
    }

    async verificarPrimeraCompra(): Promise<boolean> {
        const usuario = this.authService.currentUser();

        if (!usuario) return false;
        
        const { data, error } = await this.supabase
            .from('usuarios')
            .select('primera_compra, rol')
            .eq('id_usuario', usuario.id)
            .single();
        
        if (error) {
            console.error('Error al verificar la primera compra:', error);
            return false;
        }
        
        return data?.rol === 'cliente' && data?.primera_compra === false;
    }

    private traducirErrorCompra(mensaje: string): string {
        const traducciones: Array<[string, string]> = [
            ['No hay credito disponible', 'No hay credito disponible para el correo y codigo ingresados.'],
            ['No tenes suficiente credito', 'No tenes suficiente credito disponible.'],
            ['El cupon no existe', 'El cupon no existe, vencio o no cumplis las condiciones para usarlo.'],
            ['La clasificacion de esta pelicula requiere', 'La fecha de nacimiento indica que no cumplis la edad minima de esta pelicula.'],
            ['acompañado por un adulto', 'Para esta pelicula, el menor debe asistir acompañado por un adulto responsable.'],
            ['Una de las butacas acaba de ser adquirida', 'Una de las butacas acaba de ser adquirida por otra persona. Volve a seleccionar las butacas.'],
            ['reservada temporalmente', 'Una de las butacas esta reservada temporalmente para alguien de la lista de espera.'],
            ['No hay stock suficiente', 'No hay stock suficiente para uno de los productos seleccionados.'],
            ['La funcion no existe o ya no esta activa', 'La funcion ya no esta disponible para la compra.'],
        ];

        const traduccion = traducciones.find(([origen]) => mensaje.toLowerCase().includes(origen.toLowerCase()));

        return traduccion?.[1] ?? mensaje;
    }

    vaciarCompra(): void {
        this.compraSignal.set(null);
        this.creditoUtilizadoSignal.set(0);
    }
}
