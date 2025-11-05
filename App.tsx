import React, { useState, useEffect } from 'react';
import { useAuth } from './hooks/useAuth';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import ManageQuestions from './pages/ManageQuestions';
import ViewResults from './pages/ViewResults';
import Header from './components/Header';
import Spinner from './components/Spinner';
import StudentPortal from './pages/StudentPortal';
import TakeExam from './pages/TakeExam';

const App: React.FC = () => {
  const { user, loading } = useAuth();
  const [route, setRoute] = useState(window.location.hash);

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(window.location.hash);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-100">
        <Spinner />
      </div>
    );
  }

  const path = route.replace(/^#\//, '');
  const [page, param] = path.split('/');

  // Public Student Routes
  if (page === 'student-portal') {
    return <StudentPortal />;
  }
  if (page === 'take-exam') {
    return <TakeExam examId={param} />;
  }

  // Admin Routes
  if (!user) {
    return <Login />;
  }
  
  const renderAdminPage = () => {
      switch (page) {
        case 'dashboard':
          return <Dashboard />;
        case 'manage-questions':
          return <ManageQuestions examId={param} />;
        case 'view-results':
          return <ViewResults examId={param} />;
        default:
          window.location.hash = '#/dashboard';
          return <Dashboard />;
      }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="p-4 sm:p-6 lg:p-8">
        {renderAdminPage()}
      </main>
    </div>
  );
};

export default App;
