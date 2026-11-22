import { useState, useRef, useEffect } from "react";
import { Search, Menu, X, Loader, ChevronDown } from "lucide-react";
import { UserDropdownMenu } from "./dropdown/User Dropdown Menu/UserDropdownMenu";

interface UserData {
  username: string;
  display_name?: string;
  avatar_url?: string;
}

interface TopBarProps {
  searchQuery: string;
  isSearching: boolean;
  isSidebarCollapsed: boolean;
  isMobileView: boolean;
  isLoggedIn: boolean;
  userData?: UserData | null;
  onSignIn: () => void;
  onSignUp: () => void;
  onLogout?: () => void;
  onSettings?: () => void;
  onSearchChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSearchFocus?: () => void;
  onKeyPress: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onClearSearch: () => void;
  onToggleSidebar: () => void;
}

export const TopBar = ({
  searchQuery,
  isSearching,
  isSidebarCollapsed,
  isMobileView,
  isLoggedIn,
  userData,
  onSignIn,
  onSignUp,
  onLogout,
  onSettings,
  onSearchChange,
  onSearchFocus,
  onKeyPress,
  onClearSearch,
  onToggleSidebar
}: TopBarProps) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const displayName = userData?.display_name || userData?.username || "User";
  const initial = displayName.trim().charAt(0).toUpperCase() || "U";
  const showHandle = Boolean(userData?.username && userData.username !== displayName);
  const avatarStyle = userData?.avatar_url
    ? { backgroundImage: `url("${userData.avatar_url.replace(/"/g, '\\"')}")` }
    : undefined;

  const renderAvatar = () => userData?.avatar_url ? (
    <div className="user-avatar" style={avatarStyle} />
  ) : (
    <div className="user-icon" aria-hidden="true">
      {initial}
    </div>
  );

  return (
    <header className={`top-bar ${isSidebarCollapsed ? "collapsed" : ""}`}>
      <div className="top-bar-left">
        {isMobileView && (
          <button
            type="button"
            className="hamburger-menu-btn"
            onClick={onToggleSidebar}
            aria-label="Open menu"
          >
            <Menu size={22} />
          </button>
        )}
      </div>

      <div className={`search-container ${isSearchFocused ? "is-focused" : ""} ${searchQuery ? "has-query" : ""}`}>
        <div className="search-wrapper">
          <Search className="search-icon" size={18} />
          <input
            type="search"
            placeholder={isMobileView ? "Search music..." : "Search artists, songs, or albums"}
            className="search-input"
            value={searchQuery}
            onChange={onSearchChange}
            onKeyPress={onKeyPress}
            onFocus={() => {
              setIsSearchFocused(true);
              onSearchFocus?.();
            }}
            onBlur={() => setIsSearchFocused(false)}
            disabled={isSearching}
            aria-label="Search music"
          />

          {isSearching ? (
            <div className="search-status">
              <Loader size={18} className="spinner" />
            </div>
          ) : searchQuery ? (
            <button
              type="button"
              className="clear-search-btn"
              onClick={onClearSearch}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          ) : null}
        </div>
      </div>

      <div className="top-bar-actions">
        {!isLoggedIn ? (
          <div className="auth-buttons">
            <button type="button" className="auth-signin-btn" onClick={onSignIn}>
              Sign In
            </button>
            <button type="button" className="auth-signup-btn" onClick={onSignUp}>
              Sign Up
            </button>
          </div>
        ) : (
          <div
            className={`user-profile-section ${isDropdownOpen ? "is-open" : ""}`}
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            ref={dropdownRef}
          >
            {renderAvatar()}
            <span className="user-name-block">
              <span className="user-display-name">{displayName}</span>
              {showHandle && (
                <span className="user-handle">@{userData?.username}</span>
              )}
            </span>
            <ChevronDown size={16} className="user-chevron" />

            {isDropdownOpen && (
              <UserDropdownMenu
                displayName={displayName}
                username={userData?.username}
                avatarUrl={userData?.avatar_url}
                onSettings={onSettings}
                onLogout={onLogout}
                onClose={() => setIsDropdownOpen(false)}
              />
            )}
          </div>
        )}
      </div>
    </header>
  );
};
