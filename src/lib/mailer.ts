import nodemailer from "nodemailer";
import {
  obtenerDestinatarioOtpAutorizado,
  type CorreoOtpAutorizado,
} from "@/lib/otp-destinatarios";

export interface EnviarCorreoOTPParams {
  codigo: string;
  nombreDispositivo: string;
  correoDestino: CorreoOtpAutorizado;
}

export type AccionGestionDispositivo = "EDITAR" | "ELIMINAR";

export interface EnviarCorreoGestionDispositivoParams {
  codigo: string;
  accion: AccionGestionDispositivo;
  nombreActual: string;
  nuevoNombre?: string;
  dispositivoSolicitante: string;
  correoDestino: CorreoOtpAutorizado;
}

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function crearTransporter() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!user || !pass) {
    throw new Error(
      "Faltan las variables de entorno SMTP_USER o SMTP_PASS para el envío de correos."
    );
  }

  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

export async function enviarCorreoOTP({
  codigo,
  nombreDispositivo,
  correoDestino,
}: EnviarCorreoOTPParams): Promise<void> {
  const destinatarioAutorizado =
    obtenerDestinatarioOtpAutorizado(correoDestino);
  const remitente = process.env.SMTP_USER;

  if (!destinatarioAutorizado) {
    throw new Error(
      "El correo de destino no pertenece a la lista blanca de destinatarios OTP autorizados."
    );
  }

  const destinatario = destinatarioAutorizado.correo;

  const transporter = crearTransporter();
  const codigoSeguro = escaparHtml(codigo.trim());
  const dispositivoSeguro = escaparHtml(nombreDispositivo.trim());

  const html = `
<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Código de Autorización - Pulpería Lili</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F8FAFC;font-family:Arial,Helvetica,sans-serif;color:#1E293B;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;box-shadow:0 4px 12px rgba(8,76,131,0.08);">
            <tr>
              <td style="background-color:#084C83;padding:24px 28px;text-align:center;border-bottom:4px solid #F5A623;">
                <h1 style="margin:0;font-size:24px;font-weight:700;color:#FFFFFF;letter-spacing:0.5px;">
                  Pulpería Lili
                </h1>
                <p style="margin:6px 0 0 0;font-size:14px;color:#E2E8F0;">
                  Autorización de nuevo dispositivo
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 16px 0;font-size:16px;line-height:1.5;color:#334155;">
                  Se ha solicitado acceso al catálogo de precios desde el siguiente dispositivo:
                </p>
                <div style="background-color:#F8FAFC;border-left:4px solid #084C83;padding:12px 16px;border-radius:6px;margin-bottom:24px;">
                  <span style="font-size:13px;color:#64748B;display:block;margin-bottom:2px;">Dispositivo solicitado:</span>
                  <strong style="font-size:17px;color:#084C83;">${dispositivoSeguro}</strong>
                </div>
                <p style="margin:0 0 12px 0;font-size:15px;color:#334155;text-align:center;">
                  Ingresa este código de verificación para autorizarlo:
                </p>
                <div style="background-color:#FFFBEB;border:2px solid #F5A623;border-radius:12px;padding:18px;text-align:center;margin-bottom:24px;">
                  <span style="font-size:34px;font-weight:800;letter-spacing:8px;color:#084C83;font-family:'Courier New',Courier,monospace;">
                    ${codigoSeguro}
                  </span>
                </div>
                <p style="margin:0;font-size:13px;line-height:1.5;color:#64748B;text-align:center;">
                  Si no reconoces esta solicitud, ignora este mensaje. Ningún dispositivo obtendrá acceso sin este código.
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color:#F1F5F9;padding:16px 28px;text-align:center;font-size:12px;color:#64748B;">
                Sistema de Consulta de Precios &bull; Pulpería Lili
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
  `.trim();

  await transporter.sendMail({
    from: `"Pulpería Lili" <${remitente}>`,
    to: destinatario,
    subject: `Código de acceso (${codigoSeguro}) - ${dispositivoSeguro} | Pulpería Lili`,
    text: `Pulpería Lili - Autorización de dispositivo\n\nDispositivo solicitado: ${nombreDispositivo.trim()}\nCódigo de verificación: ${codigo.trim()}\n\nSi no reconoces esta solicitud, ignora este correo.`,
    html,
  });
}

export async function enviarCorreoGestionDispositivoOTP({
  codigo,
  accion,
  nombreActual,
  nuevoNombre,
  dispositivoSolicitante,
  correoDestino,
}: EnviarCorreoGestionDispositivoParams): Promise<void> {
  const destinatarioAutorizado =
    obtenerDestinatarioOtpAutorizado(correoDestino);
  const remitente = process.env.SMTP_USER;

  if (!destinatarioAutorizado) {
    throw new Error(
      "El correo de destino no pertenece a la lista blanca de destinatarios OTP autorizados."
    );
  }

  const destinatario = destinatarioAutorizado.correo;
  const transporter = crearTransporter();

  const codigoSeguro = escaparHtml(codigo.trim());
  const nombreActualSeguro = escaparHtml(nombreActual.trim());
  const nuevoNombreSeguro = escaparHtml((nuevoNombre ?? "").trim());
  const solicitanteSeguro = escaparHtml(dispositivoSolicitante.trim());

  const esEliminar = accion === "ELIMINAR";

  const asunto = esEliminar
    ? `Código OTP (${codigo.trim()}) para eliminar el dispositivo: ${nombreActual.trim()} | Pulpería Lili`
    : `Código OTP (${codigo.trim()}) para renombrar '${nombreActual.trim()}' a '${(nuevoNombre ?? "").trim()}' | Pulpería Lili`;

  const subtituloHeader = esEliminar
    ? "Confirmación para eliminar dispositivo"
    : "Confirmación para renombrar dispositivo";

  const colorBordeDetalle = esEliminar ? "#BA2D33" : "#084C83";

  const detalleHtml = esEliminar
    ? `
      <span style="font-size:13px;color:#64748B;display:block;margin-bottom:4px;">Acción solicitada:</span>
      <strong style="font-size:17px;color:#BA2D33;display:block;">Eliminar dispositivo: ${nombreActualSeguro}</strong>
    `
    : `
      <span style="font-size:13px;color:#64748B;display:block;margin-bottom:4px;">Acción solicitada:</span>
      <strong style="font-size:16px;color:#084C83;display:block;">Renombrar &ldquo;${nombreActualSeguro}&rdquo; &rarr; &ldquo;${nuevoNombreSeguro}&rdquo;</strong>
    `;

  const textoPlanoAccion = esEliminar
    ? `Eliminar el dispositivo: ${nombreActual.trim()}`
    : `Renombrar '${nombreActual.trim()}' a '${(nuevoNombre ?? "").trim()}'`;

  const html = `
<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Gestión de Dispositivos - Pulpería Lili</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F8FAFC;font-family:Arial,Helvetica,sans-serif;color:#1E293B;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;box-shadow:0 4px 12px rgba(8,76,131,0.08);">
            <tr>
              <td style="background-color:#084C83;padding:24px 28px;text-align:center;border-bottom:4px solid #F5A623;">
                <h1 style="margin:0;font-size:24px;font-weight:700;color:#FFFFFF;letter-spacing:0.5px;">
                  Pulpería Lili
                </h1>
                <p style="margin:6px 0 0 0;font-size:14px;color:#E2E8F0;">
                  ${subtituloHeader}
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <p style="margin:0 0 16px 0;font-size:16px;line-height:1.5;color:#334155;">
                  Se ha solicitado autorización para realizar un cambio en los dispositivos registrados:
                </p>
                <div style="background-color:#F8FAFC;border-left:4px solid ${colorBordeDetalle};padding:14px 16px;border-radius:6px;margin-bottom:24px;">
                  ${detalleHtml}
                  <span style="font-size:12px;color:#64748B;display:block;margin-top:8px;">
                    Solicitado desde: <strong>${solicitanteSeguro}</strong>
                  </span>
                </div>
                <p style="margin:0 0 12px 0;font-size:15px;color:#334155;text-align:center;">
                  Ingresa este código OTP (válido por 10 minutos) para confirmar:
                </p>
                <div style="background-color:#FFFBEB;border:2px solid #F5A623;border-radius:12px;padding:18px;text-align:center;margin-bottom:24px;">
                  <span style="font-size:34px;font-weight:800;letter-spacing:8px;color:#084C83;font-family:'Courier New',Courier,monospace;">
                    ${codigoSeguro}
                  </span>
                </div>
                <p style="margin:0;font-size:13px;line-height:1.5;color:#64748B;text-align:center;">
                  Si no autorizaste este cambio, ignora este mensaje.
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color:#F1F5F9;padding:16px 28px;text-align:center;font-size:12px;color:#64748B;">
                Gestión de Dispositivos &bull; Pulpería Lili
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
  `.trim();

  await transporter.sendMail({
    from: `"Pulpería Lili" <${remitente}>`,
    to: destinatario,
    subject: asunto,
    text: `Pulpería Lili - Gestión de Dispositivos\n\nAcción solicitada: ${textoPlanoAccion}\nSolicitado desde: ${dispositivoSolicitante.trim()}\nCódigo OTP (válido 10 min): ${codigo.trim()}\n\nSi no reconoces esta solicitud, ignora este correo.`,
    html,
  });
}
