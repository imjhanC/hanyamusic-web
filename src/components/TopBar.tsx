import { useState, useRef, useEffect } from "react";
import { Search, User, Menu, X, Loader, LogOut, Key, ChevronDown } from "lucide-react";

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
  onChangePassword?: () => void;
  onSearchChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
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
  onChangePassword,
  onSearchChange,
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
            onFocus={() => setIsSearchFocused(true)}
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
            {userData?.avatar_url ? (
              <div
                className="user-avatar"
                style={{ backgroundImage: `url(${userData.avatar_url})` }}
              />
            ) : (
              <div className="user-icon" aria-hidden="true">
                {initial ? initial : <User size={18} />}
              </div>
            )}
            <span className="user-display-name">{displayName}</span>
            <ChevronDown size={16} className="user-chevron" />

            {isDropdownOpen && (
              <div className="user-dropdown-menu" role="menu">
                <div className="dropdown-user-meta">
                  <p className="dropdown-user-name">{displayName}</p>
                  {userData?.username && (
                    <p className="dropdown-user-handle">@{userData.username}</p>
                  )}
                </div>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsDropdownOpen(false);
                    onChangePassword?.();
                  }}
                >
                  <Key size={16} />
                  Change Password
                </button>
                <div className="dropdown-divider"></div>
                <button
                  type="button"
                  className="dropdown-item delete-text"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsDropdownOpen(false);
                    onLogout?.();
                  }}
                >
                  <LogOut size={16} />
                  Log Out
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
