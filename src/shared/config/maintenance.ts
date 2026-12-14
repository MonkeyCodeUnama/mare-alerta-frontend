/**
 * Indica se o aplicativo está em modo de manutenção.
 * Controlado pela variável de ambiente PUBLIC_MAINTENANCE_MODE.
 */
export function isMaintenanceMode(): boolean {
  const raw = String(import.meta.env.PUBLIC_MAINTENANCE_MODE ?? '')
    .trim()
    .toLowerCase();
  return raw === 'true' || raw === '1' || raw === 'yes';
}

/**
 * E-mail exibido na tela de manutenção para contato de professores e avaliadores.
 * Controlado pela variável de ambiente PUBLIC_MAINTENANCE_EMAIL.
 */
export function getMaintenanceContactEmail(): string {
  return String(import.meta.env.PUBLIC_MAINTENANCE_EMAIL ?? '').trim();
}
