import React from 'react';

interface StudentHeaderProps {
    examTitle: string;
    timeLeft?: string;
    progress?: string;
}

const StudentHeader: React.FC<StudentHeaderProps> = ({ examTitle, timeLeft, progress }) => {
  return (
    <header className="bg-white shadow-md sticky top-0 z-10">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex-shrink-0">
            <h1 className="text-xl font-bold text-primary truncate">{examTitle}</h1>
          </div>
          <div className="flex items-center space-x-4">
            {progress && <span className="text-sm font-medium text-gray-600">{progress}</span>}
            {timeLeft && (
                <div className="text-sm font-semibold text-red-600 bg-red-100 px-3 py-1 rounded-full">
                    Time Left: {timeLeft}
                </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default StudentHeader;
