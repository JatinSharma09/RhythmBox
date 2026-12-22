import React from 'react';
import MaterialProgressBar from './MaterialProgressBar';

const PlayerProgressBar = ({ className = '', edgeOnly = false }) => {
  return (
    <MaterialProgressBar
      variant={edgeOnly ? 'edge' : 'dock'}
      className={className}
    />
  );
};

export default React.memo(PlayerProgressBar);
