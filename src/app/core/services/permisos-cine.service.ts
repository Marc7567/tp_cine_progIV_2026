import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service.js';

export interface RolCine {
  id_rol: number;
  nombre: string;
  descripcion: string | null;
  sistema: boolean;
}
export interface PermisoCine {
  id_permiso: number;
  codigo: string;
  seccion: string;
  descripcion: string;
}
export interface UsuarioRolCine {
  id_usuario: string;
  nombre: string;
  apellido: string;
  email: string;
  rol: string;
}

@Injectable({ providedIn: 'root' })
export class PermisosCineService {
  private readonly supabase = inject(SupabaseService).client;

  async listarRoles(): Promise<RolCine[]> {
    const { data, error } = await this.supabase
      .from('roles_cine')
      .select('*')
      .order('nombre');

    if (error) throw new Error('No se pudieron cargar los roles: ' + error.message);

    return (data ?? []) as RolCine[];
  }

  async listarPermisos(): Promise<PermisoCine[]> {
    const { data, error } = await this.supabase
      .from('permisos_cine')
      .select('*')
      .order('seccion');

    if (error) throw new Error('No se pudieron cargar los permisos: ' + error.message);

    return (data ?? []) as PermisoCine[];
  }

  async listarUsuarios(): Promise<UsuarioRolCine[]> {
    const { data, error } = await this.supabase
      .from('usuarios')
      .select('id_usuario,nombre,apellido,email,rol')
      .order('apellido')
      .order('nombre');

    if (error) throw new Error('No se pudieron cargar los usuarios: ' + error.message);

    return (data ?? []) as UsuarioRolCine[];
  }

  async permisosDeRol(idRol: number): Promise<number[]> {
    const { data, error } = await this.supabase
      .from('roles_permisos_cine')
      .select('id_permiso')
      .eq('id_rol', idRol);
    
    if (error) throw new Error('No se pudieron cargar los permisos del rol: ' + error.message);
    
    return (data ?? []).map(fila => Number(fila.id_permiso));
  }

  async crearRol(nombre: string, descripcion: string): Promise<void> {
    const { error } = await this.supabase
      .from('roles_cine')
      .insert({ nombre: nombre.trim(), 
        descripcion: descripcion.trim() || null, 
        sistema: false 
      });

    if (error) throw new Error('No se pudo crear el rol: ' + error.message);
  }

  async cambiarPermiso(idRol: number, idPermiso: number, otorgado: boolean): Promise<void> {
    const consulta = otorgado ? await this.supabase
      .from('roles_permisos_cine')
      .upsert({ id_rol: idRol, id_permiso: idPermiso })
      : await this.supabase
      .from('roles_permisos_cine')
      .delete()
      .eq('id_rol', idRol)
      .eq('id_permiso', idPermiso);
      
    if (consulta.error) throw new Error('No se pudo actualizar el permiso: ' + consulta.error.message);
  }

  async asignarRol(idUsuario: string, idRol: number): Promise<void> {
    const { data: { user } } = await this.supabase.auth.getUser();

    const { error } = await this.supabase
      .from('asignaciones_roles_cine')
      .upsert({
        id_usuario: idUsuario, 
        id_rol: idRol, 
        asignado_por: user?.id ?? null
      });
    if (error) throw new Error('No se pudo asignar el rol: ' + error.message);
  }

  async quitarRol(idUsuario: string, idRol: number): Promise<void> {
    const { error } = await this.supabase
      .from('asignaciones_roles_cine')
      .delete()
      .eq('id_usuario', idUsuario)
      .eq('id_rol', idRol);
      
    if (error) throw new Error('No se pudo quitar el rol: ' + error.message);
  }

  async rolesDeUsuario(idUsuario: string): Promise<number[]> {
    const { data, error } = await this.supabase
      .from('asignaciones_roles_cine')
      .select('id_rol')
      .eq('id_usuario', idUsuario);

    if (error) throw new Error('No se pudieron cargar los roles del usuario: ' + error.message);
    
    return (data ?? []).map(fila => Number(fila.id_rol));
  }
}
