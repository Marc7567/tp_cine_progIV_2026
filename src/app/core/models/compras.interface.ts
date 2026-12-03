export interface ProductoComprado {
  producto: any;
  cantidad: number;
}

export interface ComboComprado {
  combo: any;
  cantidad: number;
}

export interface CompraActual {
  funcion: any;
  pelicula: any;
  butaca: any;
  butacas: any[];

  comprador: {
    nombre: string;
    apellido: string;
    dni: string;
    email: string;
    fechaNacimiento: string;
    adultoAcompanante: boolean;
  };

  productos: ProductoComprado[];
  combos: ComboComprado[];
  totalCandyBar: number;
  totalCompra: number;
  codigoCompra: string;
  codigoCupon?: string | null;
  pagoRealizado: boolean;
}