import React from 'react';
import MaterialProgressBar from './MaterialProgressBar';

const FullScreenProgressBar = ({ className = '', compact = false }) => {
  return (
    <MaterialProgressBar
      variant={compact ? 'compact' : 'fullscreen'}
      className={className}
    />
  );
};

export default React.memo(FullScreenProgressBar);
