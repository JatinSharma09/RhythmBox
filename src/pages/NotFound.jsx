import React from "react";
import { Link } from "react-router-dom";

const NotFound = () => {
  return (
    <div className="flex items-center justify-center min-h-full bg-background text-ink p-4">
      <div className="text-center rb-card p-8 md:p-12 rounded-3xl shadow-xl max-w-md mx-auto space-y-5">
        <h1 className="text-7xl md:text-8xl font-extrabold text-primary tracking-tight">
          404
        </h1>
        <h2 className="text-2xl md:text-3xl font-bold text-ink">
          Page Not Found
        </h2>
        <p className="text-sm md:text-base text-ink-muted leading-relaxed">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <Link
          to="/"
          className="inline-flex items-center px-6 py-3 bg-primary hover:opacity-90 text-on-primary font-bold rounded-full shadow-md transition-transform hover:scale-105"
        >
          Go to Homepage
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
