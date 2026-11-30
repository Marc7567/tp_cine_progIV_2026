import { Injectable, inject, signal } from '@angular/core';
import { Session, User } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service.js';
import { Usuario } from '../models/usuario.interface.js';

@Injectable({
    providedIn: 'root'
})

export class AuthService {
    // obtenemos nustro Supabase (base de datos y usuario)
    private supabase = inject(SupabaseService).client;

    currentUser = signal<User | null>(null);
    currentSession = signal<Session | null>(null);
    currentUserData = signal<Usuario | null>(null);

    constructor() {
        // ejecutamos metodo 'iniciarAuthSession'
        this.iniciarAuthSession();
    }

    // Inicializa la sesión y escucha cambios
    private iniciarAuthSession(): void {
        this.supabase.auth.getSession().then(({ data: { session } }) => {
            // si hay un usuaro autenticado, guardamos 'session' en el signal
            this.currentSession.set(session);
            this.currentUser.set(session?.user ?? null); //obtenemos el usuario (si existe session) y si no guarda null

            if (session?.user) {
                // obtenemos los datos del Usuario segun si id
                this.cargarDatosUsuario(session.user.id);
            }
        });
        
        // Escuchar cambios de estado en la autenticación (actualizamos los datos)
        this.supabase.auth.onAuthStateChange((_event, session) => {
            this.currentSession.set(session);
            this.currentUser.set(session?.user ?? null);

            if (session?.user) {
                this.cargarDatosUsuario(session.user.id);
            } else {
                // el usuario cerro sesion
                this.currentUserData.set(null);
            }
        });
    }
    
    // Cargar los datos del usuario desde la tabla 'usuarios'
    async cargarDatosUsuario(IdUsu: string): Promise<Usuario | null> {
        const { data, error } = await this.supabase
            .from('usuarios')
            .select('*')
            .eq('id_usuario', IdUsu)
            .single();
        
        // conmprobamos que no hubo error
        // y que obtuvimos los datos
        if (error || !data) {
            this.currentUserData.set(null);
            return null;
        }
        
        // convertimos los datos en un objeto
        const usuario = data as Usuario;

        this.currentUserData.set(usuario);

        return usuario;
    }
    
    // Registrar un nuevo usuario (retorna una promesa con la respuesta de Supabase)
    async signUp(nombre: string, apellido: string, fechaNacimiento: string, email: string, password: string) {
        // llamamos al registro de Subapase
        return this.supabase.auth.signUp({
            options: {data: {nombre, apellido, fecha_nacimiento: fechaNacimiento}},
            password,
            email
        });
    }
    
    // Iniciar sesión
    async signIn(email: string, password: string) {
        // autenticamos el usuario con email y password
        const resultado = await this.supabase.auth.signInWithPassword({email, password});

        if (resultado.error || !resultado.data.user) {
            return resultado;
        }

        await this.cargarDatosUsuario(resultado.data.user.id);

        return resultado;
    }
    
    // Cerrar sesión
    async signOut() {
        return this.supabase.auth.signOut();
    }
}