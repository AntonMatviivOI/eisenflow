# EisenhowerFlow

Інформаційна веб-система управління щоденними задачами на основі матриці Ейзенхауера.

## Технологічний стек
- **Frontend:** HTML5, CSS3, Vanilla JavaScript, Chart.js
- **Backend:** Node.js, Express, JWT, bcryptjs
- **Database:** MySQL (`mysql2`)

## Запуск проєкту

1. Створіть базу даних у MySQL Workbench (скрипт створення БД `eisenhower_flow` та таблиць `users`, `matrices`, `tasks`, `task_templates`).
2. Скопіюйте `.env.example` у `.env` та вкажіть актуальні параметри підключення до MySQL.
3. Встановіть залежності та запустіть сервер:
   npm install
   npm start