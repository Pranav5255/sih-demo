import request from 'supertest';
import express from 'express';
import { Category } from '../../types/database';
import { UserRole } from '../../types/auth';

// Mock services
const mockCategoryService = {
  getAllCategories: jest.fn(),
  getCategoryById: jest.fn(),
  getCategoriesWithTeams: jest.fn(),
  getCategoriesByTeam: jest.fn(),
  getSelfServiceCategories: jest.fn(),
  createCategory: jest.fn(),
  updateCategory: jest.fn(),
  deleteCategory: jest.fn(),
  updateRoutingRules: jest.fn(),
};

jest.mock('../../services/CategoryService', () => ({
  CategoryService: jest.fn().mockImplementation(() => mockCategoryService)
}));

// Mock the logger
jest.mock('../../config/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
}));

// Mock the validation middleware
jest.mock('../../validation/validator', () => ({
  validateRequest: () => (_req: any, _res: any, next: any) => next(),
}));

// Mock the auth middleware
jest.mock('../../middleware/auth', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.user = {
      user_id: 'test-user-id',
      email: 'admin@powergrid.com',
      role: UserRole.ADMIN,
      team_id: 'admin-team',
    };
    next();
  },
  authorize: () => (_req: any, _res: any, next: any) => next(),
  AuthenticatedRequest: {},
}));

// Import routes after mocking
import categoryRoutes from '../../routes/categories';

describe('Category Routes', () => {
  let app: express.Application;

  const mockCategory: Category = {
    category_id: 'test-category-id',
    category_name: 'Test Category',
    default_team_id: 'test-team-id',
    auto_priority: 'medium',
    self_service_enabled: false,
    created_at: new Date('2025-10-14T14:00:00.000Z'),
    updated_at: new Date('2025-10-14T14:00:00.000Z'),
  };

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/categories', categoryRoutes);
    jest.clearAllMocks();
  });

  describe('GET /categories', () => {
    it('should retrieve all categories successfully', async () => {
      mockCategoryService.getAllCategories.mockResolvedValue([mockCategory]);

      const response = await request(app)
        .get('/categories')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: { 
          categories: [{
            ...mockCategory,
            created_at: mockCategory.created_at.toISOString(),
            updated_at: mockCategory.updated_at.toISOString(),
          }]
        },
        message: 'Categories retrieved successfully',
        timestamp: expect.any(String),
      });

      expect(mockCategoryService.getAllCategories).toHaveBeenCalled();
    });

    it('should retrieve categories with teams when requested', async () => {
      const categoryWithTeam = { ...mockCategory, team_name: 'Test Team' };
      mockCategoryService.getCategoriesWithTeams.mockResolvedValue([categoryWithTeam]);

      const response = await request(app)
        .get('/categories')
        .query({ include_teams: 'true' })
        .expect(200);

      expect(response.body.data.categories[0].team_name).toBe('Test Team');
      expect(mockCategoryService.getCategoriesWithTeams).toHaveBeenCalled();
      expect(mockCategoryService.getAllCategories).not.toHaveBeenCalled();
    });

    it('should retrieve self-service categories when requested', async () => {
      const selfServiceCategory = { ...mockCategory, self_service_enabled: true };
      mockCategoryService.getSelfServiceCategories.mockResolvedValue([selfServiceCategory]);

      const response = await request(app)
        .get('/categories')
        .query({ self_service_only: 'true' })
        .expect(200);

      expect(response.body.data.categories[0].self_service_enabled).toBe(true);
      expect(mockCategoryService.getSelfServiceCategories).toHaveBeenCalled();
    });

    it('should retrieve categories by team when team_id is provided', async () => {
      mockCategoryService.getCategoriesByTeam.mockResolvedValue([mockCategory]);

      await request(app)
        .get('/categories')
        .query({ team_id: 'test-team-id' })
        .expect(200);

      expect(mockCategoryService.getCategoriesByTeam).toHaveBeenCalledWith('test-team-id');
    });
  });

  describe('GET /categories/:id', () => {
    it('should retrieve a category by ID successfully', async () => {
      mockCategoryService.getCategoryById.mockResolvedValue(mockCategory);

      const response = await request(app)
        .get('/categories/test-category-id')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: { 
          category: {
            ...mockCategory,
            created_at: mockCategory.created_at.toISOString(),
            updated_at: mockCategory.updated_at.toISOString(),
          }
        },
        message: 'Category retrieved successfully',
        timestamp: expect.any(String),
      });

      expect(mockCategoryService.getCategoryById).toHaveBeenCalledWith('test-category-id');
    });

    it('should handle category not found', async () => {
      const error = new Error('Category not found');
      (error as any).statusCode = 404;
      (error as any).code = 'CATEGORY_NOT_FOUND';
      
      mockCategoryService.getCategoryById.mockRejectedValue(error);

      const response = await request(app)
        .get('/categories/non-existent-id')
        .expect(404);

      expect(response.body).toEqual({
        success: false,
        error: 'CATEGORY_NOT_FOUND',
        message: 'Category not found',
        timestamp: expect.any(String),
      });
    });
  });

  describe('POST /categories', () => {
    const createCategoryData = {
      category_id: 'new-category-id',
      category_name: 'New Category',
      default_team_id: 'test-team-id',
      auto_priority: 'high' as const,
      self_service_enabled: true,
    };

    it('should create a category successfully', async () => {
      const createdCategory = { ...mockCategory, ...createCategoryData };
      mockCategoryService.createCategory.mockResolvedValue(createdCategory);

      const response = await request(app)
        .post('/categories')
        .send(createCategoryData)
        .expect(201);

      expect(response.body).toEqual({
        success: true,
        data: { 
          category: {
            ...createdCategory,
            created_at: createdCategory.created_at.toISOString(),
            updated_at: createdCategory.updated_at.toISOString(),
          }
        },
        message: 'Category created successfully',
        timestamp: expect.any(String),
      });

      expect(mockCategoryService.createCategory).toHaveBeenCalledWith(createCategoryData);
    });

    it('should handle category creation errors', async () => {
      const error = new Error('Category already exists');
      (error as any).statusCode = 409;
      (error as any).code = 'CATEGORY_ALREADY_EXISTS';
      
      mockCategoryService.createCategory.mockRejectedValue(error);

      const response = await request(app)
        .post('/categories')
        .send(createCategoryData)
        .expect(409);

      expect(response.body).toEqual({
        success: false,
        error: 'CATEGORY_ALREADY_EXISTS',
        message: 'Category already exists',
        timestamp: expect.any(String),
      });
    });
  });

  describe('PATCH /categories/:id', () => {
    const updateData = {
      category_name: 'Updated Category Name',
      self_service_enabled: true,
    };

    it('should update a category successfully', async () => {
      const updatedCategory = { ...mockCategory, ...updateData };
      mockCategoryService.updateCategory.mockResolvedValue(updatedCategory);

      const response = await request(app)
        .patch('/categories/test-category-id')
        .send(updateData)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: { 
          category: {
            ...updatedCategory,
            created_at: updatedCategory.created_at.toISOString(),
            updated_at: updatedCategory.updated_at.toISOString(),
          }
        },
        message: 'Category updated successfully',
        timestamp: expect.any(String),
      });

      expect(mockCategoryService.updateCategory).toHaveBeenCalledWith('test-category-id', updateData);
    });
  });

  describe('DELETE /categories/:id', () => {
    it('should delete a category successfully', async () => {
      mockCategoryService.deleteCategory.mockResolvedValue(true);

      const response = await request(app)
        .delete('/categories/test-category-id')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        message: 'Category deleted successfully',
        timestamp: expect.any(String),
      });

      expect(mockCategoryService.deleteCategory).toHaveBeenCalledWith('test-category-id');
    });
  });

  describe('PATCH /categories/:id/routing', () => {
    const routingRules = {
      default_team_id: 'new-team-id',
      auto_priority: 'high' as const,
      self_service_enabled: true,
    };

    it('should update routing rules successfully', async () => {
      const updatedCategory = { ...mockCategory, ...routingRules };
      mockCategoryService.updateRoutingRules.mockResolvedValue(updatedCategory);

      const response = await request(app)
        .patch('/categories/test-category-id/routing')
        .send(routingRules)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: { 
          category: {
            ...updatedCategory,
            created_at: updatedCategory.created_at.toISOString(),
            updated_at: updatedCategory.updated_at.toISOString(),
          }
        },
        message: 'Routing rules updated successfully',
        timestamp: expect.any(String),
      });

      expect(mockCategoryService.updateRoutingRules).toHaveBeenCalledWith('test-category-id', routingRules);
    });
  });
});