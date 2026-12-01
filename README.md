# MediMitra 🏥
### A Smart Healthcare Management Platform

MediMitra is a full-stack healthcare management platform designed to simplify interactions between patients, doctors, laboratories, pharmacies, and healthcare administrators.

The platform brings essential healthcare services together in one place, including doctor discovery, appointment booking, laboratory test management, digital medical records, prescriptions, and medicine inventory management.

Our goal is to make healthcare services more accessible, organized, and secure through a centralized digital platform.

---

## ✨ Key Features

### 👤 Patient Portal
- Discover doctors and view their professional profiles.
- Book and manage doctor appointments.
- Book laboratory tests.
- View published laboratory reports.
- Access prescriptions and medical records.
- Share medical records through patient-controlled consent.
- Explore available medicines.

### 👨‍⚕️ Doctor Portal
- Manage professional profiles and qualifications.
- Submit profiles for administrator verification.
- Add and manage clinic or hospital associations.
- Manage appointment requests.
- Access patient information according to authorization.
- Create and manage prescriptions.

### 🧪 Laboratory Portal
- Manage laboratory test bookings.
- Process patient test requests.
- Upload and publish laboratory reports.
- Manage laboratory-related workflows securely.

### 💊 Pharmacy Portal
- Manage medicine catalogues.
- Maintain medicine availability and stock information.
- Manage pharmacy-related operations.

### 🛡️ Admin Portal
- Manage users and platform operations.
- Verify doctor profiles.
- Review and manage clinic and hospital registrations.
- Monitor healthcare service activities.
- Manage platform-level access and approvals.

---

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| React.js | Frontend user interface |
| Vite | Frontend development and build |
| Node.js | Backend runtime |
| Express.js | REST API development |
| MongoDB | Database |
| Mongoose | Database modelling and operations |
| JavaScript | Application development |
| CSS | Responsive user interface |
| JWT | Authentication |
| bcrypt | Password hashing |
| Cloudinary | Media storage where configured |
| Git & GitHub | Version control |

---

## 🏗️ Architecture

MediMitra follows a client-server architecture.

```text
                 MediMitra
                     |
          +----------+----------+
          |                     |
      Frontend               Backend
      React.js               Node.js
       Vite                  Express.js
          |                     |
          |                  REST APIs
          |                     |
          +----------+----------+
                     |
                  MongoDB
```

The frontend communicates with the backend through REST APIs. The backend handles authentication, authorization, business logic, validation, and database operations.

---

## 🔐 Security Features

- JWT-based authentication.
- Password hashing.
- Role-based access control.
- Backend request validation.
- Protected API routes.
- Patient-controlled medical record sharing.
- Authorization checks for sensitive medical records.
- Private storage and controlled access to medical reports.

---

## 📁 Project Structure

```text
MediMitra/
│
├── client/              # React frontend
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── styles/
│   └── package.json
│
├── server/              # Node.js backend
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utilities/
│   │   └── validators/
│   └── package.json
│
└── README.md
```

*Note: The structure above is a simplified overview. Refer to the actual project folders for the complete structure.*

---

## ⚙️ Installation & Setup

### 1. Clone the repository

```bash
git clone https://github.com/pl743/MediMitra.git
cd MediMitra
```

### 2. Backend Setup

```bash
cd server
npm install
```

Create a `.env` file inside the `server` directory and configure the required environment variables.

Example:

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
CLIENT_URL=http://localhost:5173
```

Add other variables required by your backend configuration.

Start the backend:

```bash
npm run dev
```

### 3. Frontend Setup

Open another terminal:

```bash
cd client
npm install
npm run dev
```

Open the local URL displayed by Vite, usually:

```text
http://localhost:5173
```

---

## 🌐 Deployment

- **Frontend:** Vercel
- **Backend:** Render
- **Database:** MongoDB Atlas

Deployment configuration and environment variables are maintained separately for development and production.

---

## 🚀 Future Improvements

- Online payment integration for appointments and laboratory tests.
- Advanced doctor and hospital search filters.
- Improved healthcare analytics and reporting.
- Mobile application support.
- Enhanced patient experience and accessibility.

---

## 🎯 Project Objective

MediMitra aims to provide a unified digital healthcare ecosystem where patients, doctors, laboratories, pharmacies, and administrators can interact through a structured and secure platform.

The project focuses on applying full-stack development concepts, database management, REST API design, authentication, authorization, and real-world software engineering practices.

---

## 👨‍💻 Contributors

Developed as an academic full-stack web development project by:

- Parth Lavti.
- Nakul Gupta.
- Hardik Lavti.

---

## 📄 License

This project is developed for educational and academic purposes.
