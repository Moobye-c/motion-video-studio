import React from 'react';
import { Composition } from 'remotion';
import { DemoD01Pipeline25D } from './segments/DemoD01Pipeline25D.js';
import { DemoD02Layers3D } from './segments/DemoD02Layers3D.js';
import { DemoD03CodeAndData } from './segments/DemoD03CodeAndData.js';
import { DemoMaster } from './DemoMaster.js';
import type { ThemeId } from '../themes/index.js';

const defaultProps: { themeId: ThemeId } = { themeId: 'tech-dark' };

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Demo-D01"
        component={DemoD01Pipeline25D}
        durationInFrames={180}
        fps={30}
        width={1280}
        height={720}
        defaultProps={defaultProps}
      />
      <Composition
        id="Demo-D02"
        component={DemoD02Layers3D}
        durationInFrames={180}
        fps={30}
        width={1280}
        height={720}
        defaultProps={defaultProps}
      />
      <Composition
        id="Demo-D03"
        component={DemoD03CodeAndData}
        durationInFrames={180}
        fps={30}
        width={1280}
        height={720}
        defaultProps={defaultProps}
      />
      <Composition
        id="Demo-Master"
        component={DemoMaster}
        durationInFrames={540}
        fps={30}
        width={1280}
        height={720}
        defaultProps={defaultProps}
      />
    </>
  );
};
