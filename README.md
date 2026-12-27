# Student ID Generator

A React + Tailwind CSS frontend and Node.js/Express + MongoDB backend.

## Features
- Student form: name, roll number, course, email
- Email OTP verification before generation
- Generates a downloadable PDF student ID card
- Emails the PDF ID card and a secure download link to the verified email
- Stores student records in MongoDB

## 1. Requirements
- Node.js 20+
- MongoDB Atlas database
- Gmail account with 2-Step Verification and an App Password

## 2. Configure the backend

```bash
cd backend
copy .env.example .env
```

Edit `backend/.env` and add your **newly rotated** credentials. Do not commit `.env`.

```env
PORT=5000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://<username>:<new-password>@<cluster>/<database>?retryWrites=true&w=majority
EMAIL_USER=your-gmail@gmail.com
EMAIL_PASSWORD=your-new-16-character-google-app-password
```

`MONGODB_URI` should include a database name, for example `student_id_generator`.

Install and start:

```bash
npm install
npm run dev
```

## 3. Configure and start the frontend

Open a second terminal:

```bash
cd frontend
copy .env.example .env
npm install
npm run dev
```

Open http://localhost:5173

## 4. Production notes
- Set `CLIENT_URL` to your deployed frontend URL.
- Set `VITE_API_URL` to your deployed backend URL (no trailing slash).
- Use HTTPS in production.
- Configure MongoDB Atlas Network Access for your deployment host.
- Keep backend `.env` private; never put MongoDB or Gmail credentials in frontend variables.
- Add rate limiting, CAPTCHA, monitoring, and an email provider with production deliverability before public launch.
- The download token is a bearer secret. Anyone possessing the link can download that card; treat it as private.
