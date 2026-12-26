import type { Metadata } from "next";
import prisma from "@/lib/prisma";
import { verificarSesionAdmin } from "@/lib/admin-auth";
import PanelAdminDispositivos, {
  type DispositivoAdminItem,
} from "@/components/PanelAdminDispositivos";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Administrar Dispositivos",
};

export default async function AdminDispositivosPage() {
  const autenticado = await verificarSesionAdmin();
  let dispositivosIniciales: DispositivoAdminItem[] = [];

  if (autenticado) {
    try {
      const registros = await prisma.dispositivoAutorizado.findMany({
        orderBy: { ultimoAcceso: "desc" },
        select: {
          id: true,
          nombre: true,
          activo: true,
          creadoEn: true,
          ultimoAcceso: true,
        },
      });

      dispositivosIniciales = registros.map((d) => ({
        id: d.id,
        nombre: d.nombre,
        activo: d.activo,
        creadoEn: d.creadoEn.toISOString(),
        ultimoAcceso: d.ultimoAcceso.toISOString(),
      }));
    } catch {
      dispositivosIniciales = [];
    }
  }

  return (
    <PanelAdminDispositivos
      autenticadoInicial={autenticado}
      dispositivosIniciales={dispositivosIniciales}
    />
  );
}
