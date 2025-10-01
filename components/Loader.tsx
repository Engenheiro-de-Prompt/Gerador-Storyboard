
import React from 'react';
import { BRAND_COLORS } from '../constants';

interface LoaderProps {
  message: string;
}

const Loader: React.FC<LoaderProps> = ({ message }) => {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex flex-col items-center justify-center z-50">
      <div className="w-16 h-16 border-4 border-dashed rounded-full animate-spin" style={{ borderColor: BRAND_COLORS.green.primary }}></div>
      <p className="mt-4 text-white text-lg font-display">{message}</p>
    </div>
  );
};

export default Loader;
