import React from 'react';
import { OverlayContainerProvider, PopOutContainerProvider, TooltipContainerProvider } from 'folds';
import { ScreenSizeProvider, useScreenSize } from '../hooks/useScreenSize';
import { CinnyNodeApp } from '../cinny-node/CinnyNodeApp';

function App() {
  const screenSize = useScreenSize();
  const portalContainer = document.getElementById('portalContainer') ?? undefined;

  return (
    <TooltipContainerProvider value={portalContainer}>
      <PopOutContainerProvider value={portalContainer}>
        <OverlayContainerProvider value={portalContainer}>
          <ScreenSizeProvider value={screenSize}>
            <CinnyNodeApp />
          </ScreenSizeProvider>
        </OverlayContainerProvider>
      </PopOutContainerProvider>
    </TooltipContainerProvider>
  );
}

export default App;
