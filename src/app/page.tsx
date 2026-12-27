import PantallaActivacion from "@/components/PantallaActivacion";
import CatalogoProductos from "@/components/CatalogoProductos";
import prisma from "@/lib/prisma";
import { verificarDispositivoActual } from "@/lib/device-auth";
import { serializarProducto, type ProductoDTO } from "@/lib/productos";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const dispositivo = await verificarDispositivoActual();

  if (!dispositivo) {
    return <PantallaActivacion />;
  }

  let productosIniciales: ProductoDTO[] = [];
  let errorInicial = false;

  try {
    const registros = await prisma.producto.findMany({
      orderBy: [{ creadoEn: "desc" }, { id: "desc" }],
    });
    productosIniciales = registros.map(serializarProducto);
  } catch {
    errorInicial = true;
  }

  return (
    <CatalogoProductos
      productosIniciales={productosIniciales}
      nombreDispositivo={dispositivo.nombre}
      errorInicial={errorInicial}
    />
  );
}
