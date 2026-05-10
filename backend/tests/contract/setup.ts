import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { config } from '../../src/config/index.js';

// MSW handlers for HR system contract stubs
export const hrHandlers = [
  http.get(`${config.hrSystem.baseUrl}/employees`, () => {
    return HttpResponse.json({
      data: [
        {
          id: 'hr-emp-1',
          email: 'employee@example.com',
          fullName: 'Test Employee',
          department: 'Engineering',
          managerId: 'hr-mgr-1',
          isActive: true,
        },
        {
          id: 'hr-mgr-1',
          email: 'manager@example.com',
          fullName: 'Test Manager',
          department: 'Engineering',
          managerId: null,
          isActive: true,
        },
      ],
      nextCursor: null,
    });
  }),

  http.get(`${config.hrSystem.baseUrl}/employees/:id`, ({ params }) => {
    return HttpResponse.json({
      id: params['id'],
      email: 'employee@example.com',
      fullName: 'Test Employee',
      department: 'Engineering',
      managerId: 'hr-mgr-1',
      isActive: true,
    });
  }),
];

export const server = setupServer(...hrHandlers);
