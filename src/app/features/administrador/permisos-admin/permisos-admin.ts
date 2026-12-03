import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PermisosCineService, PermisoCine, RolCine, UsuarioRolCine } from '../../../core/services/permisos-cine.service.js';

@Component({
  selector: 'app-permisos-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './permisos-admin.html',
  styleUrl: './permisos-admin.css'
})
export class PermisosAdmin implements OnInit {
  private readonly servicio = inject(PermisosCineService);

  roles: RolCine[] = [];
  permisos: PermisoCine[] = [];
  usuarios: UsuarioRolCine[] = [];
  permisosDelRol: number[] = [];
  rolesDelUsuario: number[] = [];
  
  idRolSeleccionado = 0;
  idUsuarioSeleccionado = '';
  idRolAAsignar = 0;
  nombreRol = '';
  descripcionRol = '';
  
  cargando = false;
  guardando = false;
  
  error = '';
  mensaje = '';

  async ngOnInit(): Promise<void> {
    await this.cargarInicial();
  }

  async cargarInicial(): Promise<void> {
    this.cargando = true;
    this.error = '';

    try {
      [this.roles, this.permisos, this.usuarios] = await Promise.all([
        this.servicio.listarRoles(),
        this.servicio.listarPermisos(),
        this.servicio.listarUsuarios()
      ]);

      if (!this.idRolSeleccionado) {
        this.idRolSeleccionado = this.roles[0]?.id_rol ?? 0;
      }

      if (!this.idRolAAsignar) {
        this.idRolAAsignar = this.roles.find((r) => !r.sistema)?.id_rol ?? this.roles[0]?.id_rol ?? 0;
      }
      
      if (!this.idUsuarioSeleccionado) {
        this.idUsuarioSeleccionado = this.usuarios[0]?.id_usuario ?? '';
      }

      await Promise.all([this.cargarPermisosRol(), this.cargarRolesUsuario()]);

    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo inicializar la administracion de permisos.';
    } finally {
      this.cargando = false;
    }
  }

  async cambiarRol(): Promise<void> {
    this.mensaje = '';

    await this.cargarPermisosRol();
  }

  async cambiarUsuario(): Promise<void> {
    this.mensaje = '';

    await this.cargarRolesUsuario();
  }

  private async cargarPermisosRol(): Promise<void> {
    if (!this.idRolSeleccionado) {
      this.permisosDelRol = [];
      return;
    }

    try {
      this.permisosDelRol = await this.servicio.permisosDeRol(Number(this.idRolSeleccionado));
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudieron cargar los permisos.';
    }
  }
  private async cargarRolesUsuario(): Promise<void> {
    if (!this.idUsuarioSeleccionado) {
      this.rolesDelUsuario = [];
      return;
    }
    try {
      this.rolesDelUsuario = await this.servicio.rolesDeUsuario(this.idUsuarioSeleccionado);
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudieron cargar los roles del usuario.';
    }
  }
  
  tienePermiso(id: number): boolean {
    return this.permisosDelRol.includes(id);
  }

  async cambiarPermiso(permiso: PermisoCine, evento: Event): Promise<void> {
    const control = evento.target as HTMLInputElement;

    this.guardando = true;
    this.error = '';
    this.mensaje = '';

    try {
      await this.servicio.cambiarPermiso(
        this.idRolSeleccionado,
        permiso.id_permiso,
        control.checked
      );

      this.permisosDelRol = control.checked
        ? [...new Set([...this.permisosDelRol, permiso.id_permiso])]
        : this.permisosDelRol.filter((id) => id !== permiso.id_permiso);
      this.mensaje = 'Permisos actualizados.';

    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo actualizar el permiso.';
    } finally {
      this.guardando = false;
    }
  }
  async crearRol(): Promise<void> {
    this.error = '';
    this.mensaje = '';

    if (this.nombreRol.trim().length < 2) {
      this.error = 'El nombre del rol debe tener al menos 2 caracteres.';
      return;
    }

    this.guardando = true;

    try {
      await this.servicio.crearRol(this.nombreRol, this.descripcionRol);
      
      this.nombreRol = '';
      this.descripcionRol = '';
      this.mensaje = 'Rol creado. Seleccionalo para configurar sus permisos.';
      
      await this.cargarInicial();

    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo crear el rol.';
    } finally {
      this.guardando = false;
    }
  }

  async asignarRol(): Promise<void> {
    this.error = '';
    this.mensaje = '';

    if (!this.idUsuarioSeleccionado || !this.idRolAAsignar) {
      this.error = 'Selecciona un usuario y un rol.';
      return;
    }

    this.guardando = true;
    
    try {
      await this.servicio.asignarRol(this.idUsuarioSeleccionado, Number(this.idRolAAsignar));

      this.mensaje = 'Rol asignado al usuario.';
      
      await this.cargarRolesUsuario();

    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo asignar el rol.';

    } finally {
      this.guardando = false;
    }
  }

  async quitarRol(idRol: number): Promise<void> {
    this.error = '';
    this.mensaje = '';
    this.guardando = true;
    
    try {
      await this.servicio.quitarRol(this.idUsuarioSeleccionado, idRol);
      
      this.mensaje = 'Rol quitado del usuario.';
      
      await this.cargarRolesUsuario();

    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo quitar el rol.';
    } finally {
      this.guardando = false;
    }
  }

  nombreRolPorId(id: number): string {
    return this.roles.find((r) => r.id_rol === id)?.nombre ?? `Rol ${id}`;
  }

  rolSeleccionado(): RolCine | undefined {
    return this.roles.find((r) => r.id_rol === Number(this.idRolSeleccionado));
  }
  
  esAdministradorSeleccionado(): boolean {
    return this.rolSeleccionado()?.nombre === 'administrador';
  }
}
