export const SESSION_EXPIRED_EVENT = "hanya-session-expired";

export class SessionExpiredError extends Error {
  constructor() {
    super("Your login expired. Sign in again.");
    this.name = "SessionExpiredError";
  }
}

export const endSession = () => {
  const hadSession = localStorage.getItem("access_token") || localStorage.getItem("user_data");
  localStorage.removeItem("access_token");
  localStorage.removeItem("user_data");
  if (!hadSession) return;
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
};

export const rejectIfUnauthorized = async (response: Response) => {
  if (response.status !== 401) return false;
  endSession();
  return true;
};
