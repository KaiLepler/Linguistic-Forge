import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Mock fetch for API testing
global.fetch = vi.fn();
