# Online Exam Management System

This is a complete system for creating, managing, and conducting online exams. It consists of two main parts: a secure **Admin Panel** for administrators and a public-facing **Student Portal** for test-takers.

---

## 1. For Administrators

The Admin Panel is the central hub for managing all aspects of the exams.

### 1.1. Logging In

-   Access the Admin Login page.
-   Use your registered email and password (provided via Firebase Authentication) to sign in.

### 1.2. Managing Exams (Dashboard)

Once logged in, you will land on the Exam Dashboard, which lists all created exams. From here you can:

-   **Create a New Exam:** Click the "Create New Exam" button. You will need to provide:
    -   Title
    -   Description
    -   Duration (in minutes)
    -   Date & Time
-   **Edit an Exam:** Click the pencil icon in the Actions column.
-   **Delete an Exam:** Click the trash can icon. **Warning:** This will permanently delete the exam and all of its associated questions and results.
-   **Copy Exam Code:** Click the copy icon to copy the unique exam code to your clipboard. You must share this code with students so they can take the test.

### 1.3. Adding Questions

After creating an exam, you must add questions. Navigate to the question management page by clicking the **plus icon** (`+`) in the Actions column for the desired exam.

You have two methods for adding questions:

#### Method A: Manual Entry

This is ideal for adding a few questions or making quick corrections.

1.  The "Manual Entry" tab is selected by default.
2.  Fill in all the fields: Question Text, Options A-D, Correct Answer, and Category.
3.  Click "Save Question".
4.  The question will appear in the "Existing Questions" table below.

#### Method B: Bulk Upload (from a CSV file)

This is the most efficient way to add many questions at once.

**CSV File Structure Rules (IMPORTANT):**

Your CSV file **must** be structured correctly to be accepted by the system.

1.  **Header Row is Mandatory:** The very first row of your file must contain the following headers. The order does not matter, but the spelling must be exact.
    -   `QuestionText`
    -   `OptionA`
    -   `OptionB`
    -   `OptionC`
    -   `OptionD`
    -   `CorrectAnswer`
    -   `Category`

2.  **Column Content Rules:**
    -   `QuestionText`: The full text of the question.
    -   `OptionA` to `OptionD`: The text for each multiple-choice option.
    -   `CorrectAnswer`: **Must be a single, uppercase letter:** `A`, `B`, `C`, or `D`.
    -   `Category`: A topic for the question (e.g., Science, History).

3.  **Marks:** You **do not** need a `Marks` column. The system automatically assigns **1 mark** to every question.

4.  **Handling Commas:** If any of your text (like in `QuestionText`) contains a comma, you **must** enclose the entire cell's content in double quotes (`"`). Most spreadsheet programs (Excel, Google Sheets) do this automatically when you save as a CSV.

**Example CSV File Content:**

```csv
QuestionText,OptionA,OptionB,OptionC,OptionD,CorrectAnswer,Category
What is the capital of France?,London,Berlin,Paris,Madrid,C,Geography
Which planet is known as the Red Planet?,Venus,Mars,Jupiter,Saturn,B,Science
"In the formula E=mc^2, what does 'c' stand for?",The speed of sound,The speed of light,The speed of time,The speed of gravity,B,Physics
```

### 1.4. Viewing Results

-   From the dashboard, click the **chart icon** in the Actions column for the desired exam.
-   This page shows summary statistics (Total Attempts, Average Score, etc.).
-   A table lists all students who took the exam. You can search, filter, and export this data to a new CSV file.

---

## 2. For Students

### 2.1. How to Take an Exam

1.  Navigate to the Student Portal (there's a link on the admin login page).
2.  Enter the **Exam Code** provided by your administrator.
3.  If the code is valid, a form will appear. Fill in your **Full Name, Email, and Seat Number**.
4.  Click "Start Exam".

### 2.2. During the Exam

-   A timer will be displayed at the top, showing the remaining time.
-   Questions are presented one at a time.
-   Select your answer and click "Next" to proceed.
-   When the timer runs out, the exam will be submitted automatically.
-   Once you finish the last question, click "Submit Exam".

### 2.3. After the Exam

-   Your final score will be displayed on the screen.
-   Your results are now saved for the administrator to review.

---

## 3. For Developers

### 3.1. Firestore Security Rules

These rules secure the database, allowing students to take exams while giving full control to authenticated administrators.

```
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {

    // The 'exams' collection and its subcollections (questions, results)
    match /exams/{examId} {

      // --- PUBLIC/STUDENT ACCESS RULES ---

      // Anyone (students) can get a single exam document to start a test.
      // This is required for the "Take Exam" page to load exam details like title and duration.
      // We deny 'list' to prevent non-admins from fetching all exams on the dashboard.
      allow get: if true;
      allow list: if request.auth != null; // Only admins can list all exams.

      // --- ADMIN ACCESS RULES ---
      // Only authenticated users (admins) can create, update, or delete exams.
      allow write: if request.auth != null;


      // --- SUBCOLLECTION: Questions ---
      match /questions/{questionId} {
        // Anyone can read the questions for a specific exam they are taking.
        allow read: if true;
        // Only admins can create, update, or delete questions.
        allow write: if request.auth != null;
      }


      // --- SUBCOLLECTION: Results ---
      match /results/{resultId} {
        // Any user (a student) can submit their result.
        allow create: if true;
        // Only admins can read, update, or delete results. This protects student privacy.
        allow read, update, delete: if request.auth != null;
      }
    }
  }
}
```
