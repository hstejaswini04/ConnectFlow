
# ConnectFlow

### Real-Time Messaging and Communication Platform

ConnectFlow is a full-stack real-time messaging application designed to provide a secure, responsive and personalized communication experience. It supports private conversations, group messaging, connection-based communication and real-time message management.

Developed as part of the QSkill Full Stack Development Internship — Slab 2, Task 4.

## Live Application

| Resource | Link |
|---|---|
| Live Application | [ConnectFlow](https://connectflow-hst.vercel.app/) |
| Backend API | [Render](https://connectflow-backend-6jbz.onrender.com/) |
| API Health Check | [Health Status](https://connectflow-backend-6jbz.onrender.com/api/health) |
| Source Code | [GitHub Repository](https://github.com/hstejaswini04/ConnectFlow) |

The backend is hosted on Render's free tier and may require additional time to respond after a period of inactivity.

## Features

### Authentication and Account Management

- User registration and login
- Email-based OTP verification
- Forgot password and password reset
- JWT-based authentication
- Refresh token and session management
- Secure password hashing
- Protected routes

### Real-Time Communication

- Private one-to-one messaging
- Group conversations
- Real-time message delivery using Socket.IO
- Persistent message history
- Message timestamps
- Online and offline indicators
- Last seen information
- Real-time typing indicators
- Delivered and read receipts
- Unread message counts
- Emoji picker
- Paginated message history

### Message Management

- Reply to individual messages
- Copy message content
- Edit sent messages
- Edited message indicators
- Delete messages for the current user
- Unsend messages for everyone
- Clear conversation history
- Delete conversations from the personal chat list
- Confirmation dialogs for destructive actions

### Connections and Privacy

- Exact username-based user discovery
- Send and receive connection requests
- Accept, decline or cancel connection requests
- Manage accepted connections
- Remove and block users
- Unblock users
- Connection-based private messaging permissions
- Conversation membership validation

### Personalization

- Editable user profiles
- Profile picture upload and cropping
- Customizable profile bio
- Light, dark and system themes
- Accent color customization
- Notification preferences
- Responsive desktop and mobile layouts
- Conversation search and filtering

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React.js, Vite, JavaScript |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas, Mongoose |
| Real-Time Communication | Socket.IO |
| Authentication | JWT, bcrypt |
| API Communication | Axios, REST APIs |
| Validation | Zod |
| Email Services | Nodemailer |
| Image Processing | Multer, Sharp |
| User Interface | CSS, Lucide React |
| Frontend Deployment | Vercel |
| Backend Deployment | Render |
| Version Control | Git, GitHub |

## System Architecture

```mermaid
flowchart TD
    A[React Frontend] <-->|REST API| B[Express Backend]
    A <-->|Socket.IO| C[Real-Time Communication]
    B --> D[Authentication and Authorization]
    C --> D
    B --> E[Application Services]
    C --> E
    E --> F[(MongoDB Atlas)]
    B --> G[Email Service]
```

The application follows a client-server architecture that separates the presentation layer, business logic, authentication, real-time communication and database operations.

Messages are persisted in MongoDB before being distributed through real-time socket events.

## Project Structure

```text
ConnectFlow/
├── client/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── styles/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   ├── vite.config.js
│   └── vercel.json
├── server/
│   ├── src/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── sockets/
│   │   ├── app.js
│   │   └── server.js
│   └── package.json
├── .gitignore
└── README.md
```

## Database Design

The application uses MongoDB with Mongoose models to manage:

| Collection | Purpose |
|---|---|
| Users | Account details, profiles and preferences |
| Conversations | Private and group conversation metadata |
| Messages | Message content, replies and delivery information |
| Connections | Connection requests and relationship permissions |
| Sessions | Authentication and refresh token sessions |

Additional authentication records support email verification and password recovery.

## API Overview

| Endpoint | Purpose |
|---|---|
| `/api/auth` | Authentication and account recovery |
| `/api/users` | User discovery and profile access |
| `/api/connections` | Connection and privacy management |
| `/api/conversations` | Private and group conversation management |
| `/api/messages` | Message history and persistence |
| `/api/profile` | Profile and preference management |
| `/api/health` | Backend and database health status |

## Real-Time Events

| Event | Purpose |
|---|---|
| `message:send` | Send a message |
| `message:new` | Receive a new message |
| `message:edit` | Edit an existing message |
| `message:updated` | Synchronize edited or unsent messages |
| `message:delete-for-me` | Hide a message for the current user |
| `message:hidden` | Synchronize personal message deletion |
| `message:unsend` | Unsend a message for everyone |
| `message:delivered` | Acknowledge message delivery |
| `message:receipt` | Synchronize delivery and read receipts |
| `conversation:read` | Mark conversation messages as read |
| `conversation:unread` | Update unread message counts |
| `conversation:cleared` | Synchronize cleared history |
| `conversation:deleted` | Synchronize conversation deletion |
| `conversation:reopened` | Synchronize reopened conversations |
| `typing:set` | Update typing status |
| `typing:update` | Receive typing status |
| `presence:update` | Synchronize online and offline status |
| `connection:update` | Synchronize connection changes |

## Security Implementation

ConnectFlow incorporates security controls at the application and communication layers:

- Password hashing using bcrypt
- JWT-based access authentication
- Refresh token session management
- HTTP-only authentication cookies
- Protected API endpoints
- Authenticated Socket.IO connections
- Conversation membership checks
- Connection-based messaging authorization
- Sender-only message editing and unsending
- User-specific message and conversation deletion
- Input validation using Zod
- API and socket rate limiting
- Helmet security headers
- Restricted CORS configuration
- Environment-based secret management
- Profile image type and size validation

ConnectFlow does not implement end-to-end encryption. Messages are stored on the backend and protected through application-level authentication and authorization.

## Local Installation

### Prerequisites

- Node.js compatible with the project's Vite version
- npm
- Git
- MongoDB Atlas account or compatible MongoDB deployment
- SMTP credentials for email verification and password recovery

### 1. Clone the Repository

```bash
git clone https://github.com/hstejaswini04/ConnectFlow.git
cd ConnectFlow
```

### 2. Configure the Backend

```bash
cd server
npm install
```

Create a `.env` file using the backend environment configuration required by the project.

Refer to `server/.env.example` and the server configuration for the required database, authentication, client origin and email service variables.

Never commit actual credentials or secret keys.

Start the backend:

```bash
npm run dev
```

### 3. Configure the Frontend

Open a separate terminal:

```bash
cd ConnectFlow/client
npm install
```

Create a `.env` file:

```env
VITE_SOCKET_URL=http://localhost:5000
```

Start the frontend:

```bash
npm run dev
```

### 4. Access the Application

```text
Frontend: http://localhost:5173
Backend:  http://localhost:5000
```

## Production Build

To generate the frontend production build:

```bash
cd client
npm run build
```

To start the backend in production:

```bash
cd server
npm start
```

## Deployment

The application is deployed using:

- Vercel for the React frontend
- Render for the Express backend and Socket.IO server
- MongoDB Atlas for persistent database storage
- GitHub for source code management and deployment integration

## Build Verification

- Backend JavaScript syntax checks completed successfully.
- Frontend production build completed successfully.
- Source code committed and pushed to GitHub.

The frontend build currently reports a non-blocking JavaScript bundle size warning. Comprehensive functional and production regression testing remains separate from build verification.

## Future Enhancements

- End-to-end encrypted messaging
- File and multimedia sharing
- Voice and video calling
- Message reactions
- Advanced message search
- Browser push notifications
- Group administration controls
- Performance optimization and code splitting
- Expanded automated integration testing

## Developer

**HS Tejaswini**

Bachelor of Engineering — Computer Science and Engineering  
KLE Technological University, Hubballi  
Graduating Batch: 2027

- [Portfolio](https://hs-tejaswini-portfolio.vercel.app/)
- [LinkedIn](https://www.linkedin.com/in/h-s-tejaswini-3a9012414)
- [GitHub](https://github.com/hstejaswini04)

---

Developed as part of the QSkill Full Stack Development Internship.

ConnectFlow — Conversations without boundaries.
