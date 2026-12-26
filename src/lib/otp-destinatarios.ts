export const DESTINATARIOS_OTP_AUTORIZADOS = [
  {
    etiqueta: "Gabriela",
    correo: "gabrielapaolaromerozapata@gmail.com",
  },
  {
    etiqueta: "Ever",
    correo: "chavesramiresever@gmail.com",
  },
] as const;

export type DestinatarioOtp = (typeof DESTINATARIOS_OTP_AUTORIZADOS)[number];
export type CorreoOtpAutorizado = DestinatarioOtp["correo"];

/**
 * Valida estrictamente en el servidor que el correo recibido coincida de forma exacta
 * con uno de los correos definidos en la lista blanca.
 * Devuelve el objeto canónico de la lista blanca o `null` si no está autorizado.
 */
export function obtenerDestinatarioOtpAutorizado(
  correo: unknown
): DestinatarioOtp | null {
  if (typeof correo !== "string") {
    return null;
  }

  const correoLimpio = correo.trim();

  const encontrado = DESTINATARIOS_OTP_AUTORIZADOS.find(
    (item) => item.correo === correoLimpio
  );

  return encontrado ?? null;
}
