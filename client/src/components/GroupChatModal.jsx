import {
  useEffect,
  useState,
  useRef,
} from "react";

import {
  X,
  Search,
  Users,
  Check,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";

import Avatar from "./Avatar.jsx";

import {
  getConnections,
} from "../services/connection.service.js";

import {
  createGroupChat,
} from "../services/chat.service.js";

import "../styles/connections.css";
import "../styles/group.css";

const getId = (user) =>
  String(user?._id || user?.id || "");

export default function GroupChatModal({
  onClose,
  onCreated,
  socket,
}) {
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");

  const [contacts, setContacts] = useState([]);
  const [selected, setSelected] = useState([]);

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const actionLock = useRef(false);

  // LOAD ACCEPTED CONNECTIONS ONLY

  useEffect(() => {
    let active = true;
    let version = 0;

    const loadContacts = async () => {
      const currentVersion = ++version;

      setLoading(true);

      try {
        const users = await getConnections();

        if (
          !active ||
          currentVersion !== version
        ) {
          return;
        }

        setContacts(users);

        const validIds = new Set(
          users.map(getId)
        );

        setSelected((previous) =>
          previous.filter((id) =>
            validIds.has(id)
          )
        );
      } catch (err) {
        if (
          active &&
          currentVersion === version
        ) {
          setContacts([]);
          setSelected([]);

          setError(
            err.response?.data?.message ||
              "Unable to load connections."
          );
        }
      } finally {
        if (
          active &&
          currentVersion === version
        ) {
          setLoading(false);
        }
      }
    };

    loadContacts();

    socket?.on(
      "connection:update",
      loadContacts
    );

    socket?.on(
      "socket:ready",
      loadContacts
    );

    return () => {
      active = false;

      socket?.off(
        "connection:update",
        loadContacts
      );

      socket?.off(
        "socket:ready",
        loadContacts
      );
    };
  }, [socket]);

  // CLOSE USING ESCAPE

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (
        event.key === "Escape" &&
        !creating
      ) {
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
  }, [onClose, creating]);

  // FILTER LOCAL CONTACTS

  const normalizedQuery = query
    .trim()
    .toLowerCase()
    .replace(/^@/, "");

  const filteredContacts = contacts.filter(
    (user) =>
      user.name
        ?.toLowerCase()
        .includes(normalizedQuery) ||
      user.username
        ?.toLowerCase()
        .includes(normalizedQuery)
  );

  const selectedUsers = contacts.filter(
    (user) => selected.includes(getId(user))
  );

  // SELECT OR REMOVE MEMBER

  const toggleMember = (userId) => {
    if (creating || loading) return;

    setError("");

    if (selected.includes(userId)) {
      setSelected((previous) =>
        previous.filter(
          (id) => id !== userId
        )
      );

      return;
    }

    if (selected.length >= 49) {
      setError(
        "A group can contain up to 50 members, including you."
      );

      return;
    }

    setSelected((previous) => [
      ...previous,
      userId,
    ]);
  };

  // CREATE GROUP

  const handleCreateGroup = async (event) => {
    event.preventDefault();

    if (
      actionLock.current ||
      loading
    ) {
      return;
    }

    setError("");

    const groupName = name.trim();

    if (
      groupName.length < 2 ||
      groupName.length > 80
    ) {
      setError(
        "Group name must contain 2–80 characters."
      );

      return;
    }

    if (selected.length < 2) {
      setError(
        "Select at least two connections."
      );

      return;
    }

    actionLock.current = true;
    setCreating(true);

    try {
      // Refresh permissions before creation.

      const latestContacts =
        await getConnections();

      const validIds = new Set(
        latestContacts.map(getId)
      );

      const validSelected = selected.filter(
        (id) => validIds.has(id)
      );

      if (
        validSelected.length !== selected.length
      ) {
        setContacts(latestContacts);
        setSelected(validSelected);

        setError(
          "Your connections have changed. Please review the selected members."
        );

        return;
      }

      const conversation =
        await createGroupChat(
          groupName,
          validSelected
        );

      await onCreated(conversation);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to create group."
      );
    } finally {
      actionLock.current = false;
      setCreating(false);
    }
  };

  const canCreate =
    !creating &&
    !loading &&
    name.trim().length >= 2 &&
    name.trim().length <= 80 &&
    selected.length >= 2 &&
    selected.length <= 49;

  return (
    <div
      className="cf-connections-overlay"
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          !creating
        ) {
          onClose();
        }
      }}
    >
      <section
        className="cf-connections-modal cf-group-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="group-modal-title"
      >
        {/* HEADER */}

        <header className="cf-connections-header">
          <div className="cf-connections-heading">
            <div className="cf-connections-logo">
              <Users size={24} />
            </div>

            <div>
              <h2 id="group-modal-title">
                Create a group
              </h2>

              <p>
                Bring your connections together.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="cf-connection-icon-btn"
            aria-label="Close group creation"
            disabled={creating}
            onClick={onClose}
          >
            <X size={23} />
          </button>
        </header>

        <form
          className="cf-group-form"
          onSubmit={handleCreateGroup}
        >
          <div className="cf-connections-content">
            {/* GROUP NAME */}

            <div className="cf-group-field">
              <label htmlFor="group-name">
                Group name
              </label>

              <div className="cf-connection-input">
                <Users size={18} />

                <input
                  id="group-name"
                  type="text"
                  value={name}
                  placeholder="Enter group name"
                  maxLength={80}
                  disabled={creating}
                  autoComplete="off"
                  onChange={(event) =>
                    setName(event.target.value)
                  }
                />
              </div>

              <span className="cf-group-character-count">
                {name.length}/80
              </span>
            </div>

            {/* SELECTED MEMBERS */}

            <div className="cf-group-section-heading">
              <h3>Selected members</h3>

              <span>
                {selected.length + 1}/50
              </span>
            </div>

            <div className="cf-group-selected">
              <div className="cf-group-chip self">
                You
                <span>Admin</span>
              </div>

              {selectedUsers.map((user) => (
                <div
                  className="cf-group-chip"
                  key={getId(user)}
                >
                  <span>{user.name}</span>

                  <button
                    type="button"
                    disabled={creating || loading}
                    aria-label={`Remove ${user.name}`}
                    onClick={() =>
                      toggleMember(getId(user))
                    }
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>

            {/* CONTACT SEARCH */}

            <div className="cf-group-section-heading">
              <h3>Add connections</h3>

              <span>
                {contacts.length} contacts
              </span>
            </div>

            <div className="cf-connection-input cf-group-search">
              <Search size={18} />

              <input
                type="text"
                value={query}
                placeholder="Search your connections"
                aria-label="Search accepted connections"
                disabled={creating}
                onChange={(event) =>
                  setQuery(event.target.value)
                }
              />
            </div>

            {/* CONNECTION LIST */}

            {loading ? (
              <div className="cf-connection-loading">
                <LoaderCircle
                  size={28}
                  className="cf-spin"
                />

                <p>Loading connections...</p>
              </div>
            ) : contacts.length === 0 ? (
              <div className="cf-connection-empty">
                <div className="cf-connection-empty-icon">
                  <Users size={30} />
                </div>

                <h3>No connections yet</h3>

                <p>
                  Add and connect with at least
                  two people before creating a
                  group.
                </p>
              </div>
            ) : filteredContacts.length === 0 ? (
              <div className="cf-connection-empty">
                <h3>No matching connections</h3>

                <p>
                  Try another name or username.
                </p>
              </div>
            ) : (
              filteredContacts.map((user) => {
                const userId = getId(user);

                const isSelected =
                  selected.includes(userId);

                return (
                  <button
                    key={userId}
                    type="button"
                    className={`cf-connection-user cf-group-user ${
                      isSelected ? "selected" : ""
                    }`}
                    aria-pressed={isSelected}
                    disabled={creating}
                    onClick={() =>
                      toggleMember(userId)
                    }
                  >
                    <Avatar
                      user={user}
                      size={42}
                    />

                    <div className="cf-connection-user-info">
                      <strong>{user.name}</strong>

                      <span>
                        @{user.username}
                      </span>
                    </div>

                    <div
                      className={`cf-group-checkbox ${
                        isSelected ? "checked" : ""
                      }`}
                    >
                      {isSelected && (
                        <Check size={16} />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* ERROR */}

          {error && (
            <div
              className="cf-connection-alert error cf-group-error"
              role="alert"
            >
              {error}

              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setError("")}
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* FOOTER */}

          <footer className="cf-group-footer">
            <div className="cf-group-privacy">
              <ShieldCheck size={18} />

              <p>
                Only accepted connections can
                be added to your new group.
              </p>
            </div>

            <button
              type="submit"
              className="cf-connection-btn primary cf-group-create"
              disabled={!canCreate}
            >
              {creating ? (
                <>
                  <LoaderCircle
                    size={18}
                    className="cf-spin"
                  />

                  Creating group...
                </>
              ) : (
                <>
                  <Users size={18} />

                  Create group
                </>
              )}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}