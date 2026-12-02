import { Injectable, inject, signal } from '@angular/core';
import { Session, User } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service.js';
import { Usuario } from '../models/usuario.interface.js';
import { ActividadService } from './services-admin/actividad.service.js';

@Injectable({
    providedIn: 'root',
})
export class AuthService {
    private readonly supabase = inject(SupabaseService).client;
    private readonly actividadService = inject(ActividadService);

    currentUser = signal<User | null>(null);
    currentSession = signal<Session | null>(null);
    currentUserData = signal<Usuario | null>(null);

    constructor() {
        this.iniciarAuthSession();
    }

    // Inicializa la sesion y escucha los cambios de autenticacion.
    private iniciarAuthSession(): void {
        this.supabase.auth.getSession().then(({ data: { session } }) => {
            this.currentSession.set(session);
            this.currentUser.set(session?.user ?? null);

            if (session?.user) {
                void this.cargarDatosUsuario(session.user.id);
            }
        });

        this.supabase.auth.onAuthStateChange((_event, session) => {
            this.currentSession.set(session);
            this.currentUser.set(session?.user ?? null);

            if (session?.user) {
                void this.cargarDatosUsuario(session.user.id);
            } else {
                this.currentUserData.set(null);
            }
        });
    }

    // Carga los datos del usuario desde la tabla usuarios.
    async cargarDatosUsuario(IdUsu: string): Promise<Usuario | null> {
        const { data, error } = await this.supabase
            .from('usuarios')
            .select('*')
            .eq('id_usuario', IdUsu)
            .single();

        if (error || !data) {
            this.currentUserData.set(null);
            return null;
        }

        const usuario = data as Usuario;
        this.currentUserData.set(usuario);

        return usuario;
    }

    // Registra un usuario nuevo.
    async signUp(
        nombre: string,
        apellido: string,
        fechaNacimiento: string,
        email: string,
        password: string,
    ) {
        return this.supabase.auth.signUp({
            options: {
                data: {
                    nombre,
                    apellido,
                    fecha_nacimiento: fechaNacimiento,
                },
            },
            password,
            email,
        });
    }

    // Inicia sesion y registra la actividad del personal.
    async signIn(email: string, password: string) {
        const resultado = await this.supabase.auth.signInWithPassword({
            email,
            password,
        });

        if (resultado.error || !resultado.data.user) {
            return resultado;
        }

        const usuario = await this.cargarDatosUsuario(
            resultado.data.user.id,
        );

        if (
            usuario &&
            (usuario.rol === 'administrador' ||
                usuario.rol === 'empleado')
        ) {
            const nombreCompleto =
                `${usuario.nombre ?? ''} ${usuario.apellido ?? ''}`.trim();

            await this.actividadService.registrar(
                'inicio_sesion',
                `Inicio de sesion de ${usuario.rol}: ${nombreCompleto || usuario.email || email}.`,
            );
        }

        return resultado;
    }

    // Cierra la sesion.
    async signOut() {
        return this.supabase.auth.signOut();
    }
}
