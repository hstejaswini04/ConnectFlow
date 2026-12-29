import {
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";

import {
  X,
  Search,
  Users,
  UserPlus,
  UserCheck,
  UserMinus,
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  MessageCircle,
  ShieldCheck,
  Check,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";

import Avatar from "./Avatar.jsx";

import {
  searchByUsername,
  getConnections,
  getIncomingRequests,
  getOutgoingRequests,
  getBlockedUsers,
  sendConnectionRequest,
  acceptConnectionRequest,
  declineConnectionRequest,
  cancelConnectionRequest,
  removeConnection,
  blockUser,
  unblockUser,
} from "../services/connection.service.js";

import "../styles/connections.css";

const getId = (user) =>
  String(user?._id || user?.id || "");

const getError = (error) =>
  error.response?.data?.message ||
  error.message ||
  "Something went wrong.";

const tabs = [
  {
    id: "search",
    label: "Find people",
    icon: Search,
  },
  {
    id: "incoming",
    label: "Incoming",
    icon: ArrowDownLeft,
  },
  {
    id: "outgoing",
    label: "Sent",
    icon: ArrowUpRight,
  },
  {
    id: "contacts",
    label: "Contacts",
    icon: Users,
  },
  {
    id: "blocked",
    label: "Blocked",
    icon: Ban,
  },
];

function UserRow({ user, children }) {
  if (!user) return null;

  return (
    <div className="cf-connection-user">
      <Avatar user={user} size={44} />

      <div className="cf-connection-user-info">
        <strong>{user.name}</strong>
        <span>@{user.username}</span>
      </div>

      <div className="cf-connection-actions">
        {children}
      </div>
    </div>
  );
}

function EmptyState({ icon: Icon, title, text }) {
  return (
    <div className="cf-connection-empty">
      <div className="cf-connection-empty-icon">
        <Icon size={30} />
      </div>

      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

export default function ConnectionsModal({
  onClose,
  onStartChat,
  onChanged,
  socket,
}) {
  const [tab, setTab] = useState("search");

  const [username, setUsername] = useState("");
  const [searchResults, setSearchResults] =
    useState([]);

  const [searched, setSearched] = useState(false);

  const [contacts, setContacts] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [blocked, setBlocked] = useState([]);

  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [confirmation, setConfirmation] =
    useState(null);

  const refreshVersion = useRef(0);
  const searchVersion = useRef(0);
  const actionLock = useRef(false);

  // LOAD CONNECTION DATA

  const refreshConnections = useCallback(
    async (showLoading = true) => {
      const version = ++refreshVersion.current;

      if (showLoading) {
        setLoading(true);
      }

      try {
        const [
          contactsData,
          incomingData,
          outgoingData,
          blockedData,
        ] = await Promise.all([
          getConnections(),
          getIncomingRequests(),
          getOutgoingRequests(),
          getBlockedUsers(),
        ]);

        if (version !== refreshVersion.current) {
          return;
        }

        setContacts(contactsData);
        setIncoming(incomingData);
        setOutgoing(outgoingData);
        setBlocked(blockedData);

        // Invalidate old search results when
        // connection permissions change.

        searchVersion.current += 1;

        setSearchResults([]);
        setSearched(false);
        setSearching(false);
      } catch (err) {
        if (version === refreshVersion.current) {
          setError(getError(err));
        }
      } finally {
        if (version === refreshVersion.current) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    refreshConnections();

    return () => {
      refreshVersion.current += 1;
      searchVersion.current += 1;
    };
  }, [refreshConnections]);

  // REAL-TIME CONNECTION UPDATES

  useEffect(() => {
    if (!socket) return;

    const handleUpdate = () => {
      refreshConnections(false);
    };

    socket.on("connection:update", handleUpdate);

    socket.on("socket:ready", handleUpdate);

    return () => {
      socket.off("connection:update", handleUpdate);

      socket.off("socket:ready", handleUpdate);
    };
  }, [socket, refreshConnections]);

  // CLOSE USING ESCAPE

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;

      if (busy) return;

      if (confirmation) {
        setConfirmation(null);
      } else {
        onClose();
      }
    };

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [onClose, busy, confirmation]);

  // EXACT USERNAME SEARCH

  const handleSearch = async (event) => {
    event.preventDefault();

    if (searching || busy) return;

    const normalized = username
      .trim()
      .replace(/^@/, "")
      .toLowerCase();

    setError("");
    setSuccess("");

    if (!/^[a-z0-9_]{3,25}$/.test(normalized)) {
      setError("Enter a valid exact username.");
      return;
    }

    const version = ++searchVersion.current;

    setSearching(true);
    setSearchResults([]);
    setSearched(false);

    try {
      const users = await searchByUsername(
        normalized
      );

      if (version !== searchVersion.current) {
        return;
      }

      setSearchResults(users);
      setSearched(true);
    } catch (err) {
      if (version === searchVersion.current) {
        setError(getError(err));
      }
    } finally {
      if (version === searchVersion.current) {
        setSearching(false);
      }
    }
  };

  // PERFORM CONNECTION ACTION

  const performAction = async (
    action,
    id,
    message
  ) => {
    if (actionLock.current) return;

    actionLock.current = true;

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      await action(id);

      setConfirmation(null);
      setSuccess(message);

      await refreshConnections(false);

      if (onChanged) {
        await onChanged();
      }
    } catch (err) {
      setError(getError(err));
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };

  // START PRIVATE CHAT

  const handleStartChat = async (user) => {
    if (actionLock.current) return;

    actionLock.current = true;

    setBusy(true);
    setError("");

    try {
      await onStartChat(getId(user));
    } catch (err) {
      setError(getError(err));
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };

  // CONFIRM SENSITIVE ACTIONS

  const confirmRemove = (user) => {
    setConfirmation({
      title: "Remove connection?",
      text: `You and ${user.name} will no longer be able to send new private messages. Existing chat history will remain.`,
      label: "Remove",
      action: removeConnection,
      id: getId(user),
      message: "Connection removed.",
    });
  };

  const confirmBlock = (user) => {
    setConfirmation({
      title: "Block this user?",
      text: `${user.name} will no longer be able to send you private messages or connection requests. Existing shared group messages may remain visible.`,
      label: "Block",
      action: blockUser,
      id: getId(user),
      message: "User blocked.",
    });
  };

  const confirmUnblock = (user) => {
    setConfirmation({
      title: "Unblock this user?",
      text: `Unblocking ${user.name} will not automatically restore your previous connection.`,
      label: "Unblock",
      action: unblockUser,
      id: getId(user),
      message: "User unblocked.",
    });
  };

  const renderSearchActions = (user) => {
    switch (user.connectionStatus) {
      case "accepted":
        return (
          <button
            className="cf-connection-btn primary"
            disabled={busy}
            onClick={() => handleStartChat(user)}
          >
            <MessageCircle size={16} />
            Chat
          </button>
        );

      case "outgoing":
        return (
          <button
            className="cf-connection-btn secondary"
            disabled={busy}
            onClick={() =>
              performAction(
                cancelConnectionRequest,
                user.connectionId,
                "Request cancelled."
              )
            }
          >
            Cancel
          </button>
        );

      case "incoming":
        return (
          <>
            <button
              className="cf-connection-btn primary"
              disabled={busy}
              onClick={() =>
                performAction(
                  acceptConnectionRequest,
                  user.connectionId,
                  "Connection accepted."
                )
              }
            >
              <Check size={16} />
              Accept
            </button>

            <button
              className="cf-connection-btn secondary"
              disabled={busy}
              onClick={() =>
                performAction(
                  declineConnectionRequest,
                  user.connectionId,
                  "Request declined."
                )
              }
            >
              Decline
            </button>
          </>
        );

      default:
        return (
          <>
            <button
              className="cf-connection-btn primary"
              disabled={busy}
              onClick={() =>
                performAction(
                  sendConnectionRequest,
                  getId(user),
                  "Connection request sent."
                )
              }
            >
              <UserPlus size={16} />
              Add
            </button>

            <button
              className="cf-connection-icon-btn danger"
              title="Block user"
              aria-label="Block user"
              disabled={busy}
              onClick={() => confirmBlock(user)}
            >
              <Ban size={17} />
            </button>
          </>
        );
    }
  };

  return (
    <div
      className="cf-connections-overlay"
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          !busy &&
          !confirmation
        ) {
          onClose();
        }
      }}
    >
      <section
        className="cf-connections-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="connections-title"
      >
        {/* HEADER */}

        <header className="cf-connections-header">
          <div className="cf-connections-heading">
            <div className="cf-connections-logo">
              <Users size={24} />
            </div>

            <div>
              <h2 id="connections-title">
                Connections
              </h2>

              <p>Connect with people you know.</p>
            </div>
          </div>

          <div className="cf-connections-header-actions">
            <button
              className="cf-connection-icon-btn"
              title="Refresh"
              aria-label="Refresh connections"
              disabled={loading || busy}
              onClick={() => refreshConnections()}
            >
              <RefreshCw
                size={19}
                className={loading ? "cf-spin" : ""}
              />
            </button>

            <button
              className="cf-connection-icon-btn"
              aria-label="Close connections"
              disabled={busy}
              onClick={onClose}
            >
              <X size={23} />
            </button>
          </div>
        </header>

        {/* TABS */}

        <nav
          className="cf-connections-tabs"
          aria-label="Connection categories"
        >
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`cf-connection-tab ${
                tab === id ? "active" : ""
              }`}
              aria-pressed={tab === id}
              disabled={busy}
              onClick={() => {
                setTab(id);
                setError("");
                setSuccess("");
              }}
            >
              <Icon size={16} />

              {label}

              {id === "incoming" &&
                incoming.length > 0 && (
                  <span className="cf-connection-count">
                    {incoming.length}
                  </span>
                )}
            </button>
          ))}
        </nav>

        {/* ALERTS */}

        {error && (
          <div
            className="cf-connection-alert error"
            role="alert"
          >
            {error}

            <button
              aria-label="Dismiss error"
              onClick={() => setError("")}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {success && (
          <div
            className="cf-connection-alert success"
            role="status"
          >
            <Check size={17} />

            <span>{success}</span>

            <button
              aria-label="Dismiss notification"
              onClick={() => setSuccess("")}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* MAIN CONTENT */}

        <div className="cf-connections-content">
          {loading ? (
            <div className="cf-connection-loading">
              <LoaderCircle
                className="cf-spin"
                size={30}
              />
              <p>Loading connections...</p>
            </div>
          ) : (
            <>
              {/* SEARCH */}

              {tab === "search" && (
                <>
                  <form
                    className="cf-connection-search"
                    onSubmit={handleSearch}
                  >
                    <div className="cf-connection-input">
                      <Search size={19} />

                      <input
                        type="text"
                        value={username}
                        placeholder="Enter exact username"
                        aria-label="Exact username"
                        maxLength={26}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        disabled={busy}
                        onChange={(event) => {
                          searchVersion.current += 1;

                          setUsername(
                            event.target.value
                          );

                          setSearchResults([]);
                          setSearched(false);
                          setSearching(false);
                        }}
                      />
                    </div>

                    <button
                      type="submit"
                      className="cf-connection-btn primary"
                      disabled={
                        searching ||
                        busy ||
                        !username.trim()
                      }
                    >
                      {searching ? (
                        <LoaderCircle
                          size={18}
                          className="cf-spin"
                        />
                      ) : (
                        "Search"
                      )}
                    </button>
                  </form>

                  <p className="cf-connection-hint">
                    Search using the person's exact
                    username. Email addresses and public
                    user directories are not available.
                  </p>

                  {searching ? (
                    <div className="cf-connection-loading">
                      <LoaderCircle
                        size={28}
                        className="cf-spin"
                      />
                      <p>Searching...</p>
                    </div>
                  ) : searchResults.length > 0 ? (
                    searchResults.map((user) => (
                      <UserRow
                        key={getId(user)}
                        user={user}
                      >
                        {renderSearchActions(user)}
                      </UserRow>
                    ))
                  ) : searched ? (
                    <EmptyState
                      icon={Search}
                      title="No user found"
                      text="Check the exact username and try again."
                    />
                  ) : (
                    <EmptyState
                      icon={UserPlus}
                      title="Find someone you know"
                      text="Enter their username to send a connection request."
                    />
                  )}
                </>
              )}

              {/* INCOMING REQUESTS */}

              {tab === "incoming" && (
                <>
                  {incoming.length === 0 ? (
                    <EmptyState
                      icon={ArrowDownLeft}
                      title="No incoming requests"
                      text="New connection requests will appear here."
                    />
                  ) : (
                    incoming.map((request) => (
                      <UserRow
                        key={request._id}
                        user={request.user}
                      >
                        <button
                          className="cf-connection-btn primary"
                          disabled={busy}
                          onClick={() =>
                            performAction(
                              acceptConnectionRequest,
                              request._id,
                              "Connection accepted."
                            )
                          }
                        >
                          <Check size={16} />
                          Accept
                        </button>

                        <button
                          className="cf-connection-btn secondary"
                          disabled={busy}
                          onClick={() =>
                            performAction(
                              declineConnectionRequest,
                              request._id,
                              "Request declined."
                            )
                          }
                        >
                          Decline
                        </button>

                        <button
                          className="cf-connection-icon-btn danger"
                          title="Block user"
                          aria-label="Block user"
                          disabled={busy}
                          onClick={() =>
                            confirmBlock(request.user)
                          }
                        >
                          <Ban size={17} />
                        </button>
                      </UserRow>
                    ))
                  )}
                </>
              )}

              {/* OUTGOING REQUESTS */}

              {tab === "outgoing" && (
                <>
                  {outgoing.length === 0 ? (
                    <EmptyState
                      icon={ArrowUpRight}
                      title="No sent requests"
                      text="Your pending connection requests will appear here."
                    />
                  ) : (
                    outgoing.map((request) => (
                      <UserRow
                        key={request._id}
                        user={request.user}
                      >
                        <span className="cf-connection-pending">
                          Pending
                        </span>

                        <button
                          className="cf-connection-btn secondary"
                          disabled={busy}
                          onClick={() =>
                            performAction(
                              cancelConnectionRequest,
                              request._id,
                              "Request cancelled."
                            )
                          }
                        >
                          Cancel
                        </button>
                      </UserRow>
                    ))
                  )}
                </>
              )}

              {/* ACCEPTED CONTACTS */}

              {tab === "contacts" && (
                <>
                  {contacts.length === 0 ? (
                    <EmptyState
                      icon={UserCheck}
                      title="No connections yet"
                      text="Accepted connections will appear here. Add someone using their username."
                    />
                  ) : (
                    contacts.map((user) => (
                      <UserRow
                        key={getId(user)}
                        user={user}
                      >
                        <button
                          className="cf-connection-btn primary"
                          disabled={busy}
                          onClick={() =>
                            handleStartChat(user)
                          }
                        >
                          <MessageCircle size={16} />
                          Chat
                        </button>

                        <button
                          className="cf-connection-icon-btn"
                          title="Remove connection"
                          aria-label="Remove connection"
                          disabled={busy}
                          onClick={() =>
                            confirmRemove(user)
                          }
                        >
                          <UserMinus size={18} />
                        </button>

                        <button
                          className="cf-connection-icon-btn danger"
                          title="Block user"
                          aria-label="Block user"
                          disabled={busy}
                          onClick={() =>
                            confirmBlock(user)
                          }
                        >
                          <Ban size={17} />
                        </button>
                      </UserRow>
                    ))
                  )}
                </>
              )}

              {/* BLOCKED USERS */}

              {tab === "blocked" && (
                <>
                  {blocked.length === 0 ? (
                    <EmptyState
                      icon={ShieldCheck}
                      title="No blocked users"
                      text="Users you block will appear here."
                    />
                  ) : (
                    blocked.map((user) => (
                      <UserRow
                        key={getId(user)}
                        user={user}
                      >
                        <button
                          className="cf-connection-btn secondary"
                          disabled={busy}
                          onClick={() =>
                            confirmUnblock(user)
                          }
                        >
                          Unblock
                        </button>
                      </UserRow>
                    ))
                  )}
                </>
              )}
            </>
          )}
        </div>

        {/* FOOTER */}

        <footer className="cf-connections-footer">
          <ShieldCheck size={19} />

          <p>
            Only accepted connections can send new
            private messages to each other.
          </p>
        </footer>

        {/* CONFIRMATION DIALOG */}

        {confirmation && (
          <div className="cf-connection-confirm-overlay">
            <div
              className="cf-connection-confirm"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="connection-confirm-title"
            >
              <div className="cf-connection-confirm-icon">
                <ShieldCheck size={27} />
              </div>

              <h3 id="connection-confirm-title">
                {confirmation.title}
              </h3>

              <p>{confirmation.text}</p>

              {error && (
                <p
                  className="cf-connection-confirm-error"
                  role="alert"
                >
                  {error}
                </p>
              )}

              <div className="cf-connection-confirm-actions">
                <button
                  className="cf-connection-btn secondary"
                  disabled={busy}
                  onClick={() =>
                    setConfirmation(null)
                  }
                >
                  Cancel
                </button>

                <button
                  className="cf-connection-btn danger"
                  disabled={busy}
                  onClick={() =>
                    performAction(
                      confirmation.action,
                      confirmation.id,
                      confirmation.message
                    )
                  }
                >
                  {busy ? (
                    <LoaderCircle
                      size={18}
                      className="cf-spin"
                    />
                  ) : (
                    confirmation.label
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}