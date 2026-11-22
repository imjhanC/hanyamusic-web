import { LogOut, Settings } from "lucide-react";
import "./styles/userDropdownMenu.css";

interface UserDropdownMenuProps {
    displayName: string;
    username?: string;
    avatarUrl?: string;
    onSettings?: () => void;
    onLogout?: () => void;
    onClose: () => void;
}

export const UserDropdownMenu = ({
    displayName,
    username,
    avatarUrl,
    onSettings,
    onLogout,
    onClose
}: UserDropdownMenuProps) => {
    const initial = displayName.trim().charAt(0).toUpperCase() || "U";
    const showHandle = Boolean(username && username !== displayName);
    const avatarStyle = avatarUrl
        ? { backgroundImage: `url("${avatarUrl.replace(/"/g, '\\"')}")` }
        : undefined;

    return (
        <div
            className="user-dropdown-menu"
            role="menu"
            onClick={(e) => e.stopPropagation()}
        >
            <div className="dropdown-identity">
                {avatarUrl ? (
                    <div className="dropdown-avatar" style={avatarStyle} />
                ) : (
                    <div className="dropdown-avatar dropdown-avatar-fallback" aria-hidden="true">
                        {initial}
                    </div>
                )}
                <div className="dropdown-identity-copy">
                    <p className="dropdown-name">{displayName}</p>
                    {showHandle && <p className="dropdown-handle">@{username}</p>}
                </div>
            </div>

            <button
                type="button"
                className="dropdown-item"
                role="menuitem"
                onClick={() => {
                    onClose();
                    onSettings?.();
                }}
            >
                <span className="dropdown-item-icon">
                    <Settings size={16} />
                </span>
                Settings
            </button>
            <button
                type="button"
                className="dropdown-item dropdown-logout"
                role="menuitem"
                onClick={() => {
                    onClose();
                    onLogout?.();
                }}
            >
                <span className="dropdown-item-icon">
                    <LogOut size={16} />
                </span>
                Log out
            </button>
        </div>
    );
};
