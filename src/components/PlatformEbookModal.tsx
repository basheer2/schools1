import React from 'react';
import {
  PlatformComprehensiveEBook,
  type PlatformComprehensiveEBookProps,
} from './PlatformComprehensiveEBook';

export type PlatformEbookModalProps = PlatformComprehensiveEBookProps;

export const PlatformEbookModal: React.FC<PlatformEbookModalProps> = (props) => (
  <PlatformComprehensiveEBook {...props} />
);

export { PlatformComprehensiveEBook };
