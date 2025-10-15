import { Router, Response } from 'express';
import { CategoryService } from '../services/CategoryService';
import { authenticate, AuthenticatedRequest, authorize } from '../middleware/auth';
import { Permission } from '../types/auth';
import { validateRequest } from '../validation/validator';
import { createCategorySchema, updateCategorySchema } from '../validation/schemas';
import { logError, logInfo } from '../config/logger';

const router = Router();
const categoryService = new CategoryService();

/**
 * GET /categories
 * Get all categories
 */
router.get('/', authenticate, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const includeTeams = req.query['include_teams'] === 'true';
    const selfServiceOnly = req.query['self_service_only'] === 'true';
    const teamId = req.query['team_id'] as string;
    
    let categories;
    
    if (teamId) {
      categories = await categoryService.getCategoriesByTeam(teamId);
    } else if (selfServiceOnly) {
      categories = await categoryService.getSelfServiceCategories();
    } else if (includeTeams) {
      categories = await categoryService.getCategoriesWithTeams();
    } else {
      categories = await categoryService.getAllCategories();
    }

    logInfo('Categories retrieved successfully', {
      userId: req.user!.user_id,
      categoryCount: categories.length,
      includeTeams,
      selfServiceOnly,
      teamId,
    });

    res.json({
      success: true,
      data: { categories },
      message: 'Categories retrieved successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'GET /categories',
      userId: req.user?.user_id,
      query: req.query,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to retrieve categories';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'CATEGORIES_RETRIEVAL_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * GET /categories/:id
 * Get a specific category by ID
 */
router.get('/:id', authenticate, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const categoryId = req.params['id'];
    
    if (!categoryId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_CATEGORY_ID',
        message: 'Category ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const category = await categoryService.getCategoryById(categoryId);

    logInfo('Category retrieved successfully', {
      categoryId,
      userId: req.user!.user_id,
    });

    res.json({
      success: true,
      data: { category },
      message: 'Category retrieved successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'GET /categories/:id',
      categoryId: req.params['id'],
      userId: req.user?.user_id,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to retrieve category';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'CATEGORY_RETRIEVAL_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * POST /categories
 * Create a new category (Admin only)
 */
router.post('/', authenticate, authorize(Permission.MANAGE_CATEGORIES), validateRequest({ body: createCategorySchema }), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const categoryData = req.body;
    const userId = req.user!.user_id;

    const category = await categoryService.createCategory(categoryData);

    logInfo('Category created successfully', {
      categoryId: category.category_id,
      categoryName: category.category_name,
      userId,
    });

    res.status(201).json({
      success: true,
      data: { category },
      message: 'Category created successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'POST /categories',
      userId: req.user?.user_id,
      body: req.body,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to create category';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'CATEGORY_CREATION_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * PATCH /categories/:id
 * Update a category (Admin/IT Manager only)
 */
router.patch('/:id', authenticate, authorize(Permission.MANAGE_CATEGORIES), validateRequest({ body: updateCategorySchema }), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const categoryId = req.params['id'];
    const updateData = req.body;
    const userId = req.user!.user_id;

    if (!categoryId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_CATEGORY_ID',
        message: 'Category ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const updatedCategory = await categoryService.updateCategory(categoryId, updateData);

    logInfo('Category updated successfully', {
      categoryId,
      userId,
      updatedFields: Object.keys(updateData),
    });

    res.json({
      success: true,
      data: { category: updatedCategory },
      message: 'Category updated successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'PATCH /categories/:id',
      categoryId: req.params['id'],
      userId: req.user?.user_id,
      body: req.body,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to update category';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'CATEGORY_UPDATE_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * DELETE /categories/:id
 * Delete a category (Admin only)
 */
router.delete('/:id', authenticate, authorize(Permission.MANAGE_CATEGORIES), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const categoryId = req.params['id'];
    const userId = req.user!.user_id;

    if (!categoryId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_CATEGORY_ID',
        message: 'Category ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    await categoryService.deleteCategory(categoryId);

    logInfo('Category deleted successfully', {
      categoryId,
      userId,
    });

    res.json({
      success: true,
      message: 'Category deleted successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'DELETE /categories/:id',
      categoryId: req.params['id'],
      userId: req.user?.user_id,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to delete category';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'CATEGORY_DELETION_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * PATCH /categories/:id/routing
 * Update category routing rules (Admin/IT Manager only)
 */
router.patch('/:id/routing', authenticate, authorize(Permission.MANAGE_CATEGORIES), async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const categoryId = req.params['id'];
    const { default_team_id, auto_priority, self_service_enabled } = req.body;
    const userId = req.user!.user_id;

    if (!categoryId) {
      res.status(400).json({
        success: false,
        error: 'INVALID_CATEGORY_ID',
        message: 'Category ID is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const updatedCategory = await categoryService.updateRoutingRules(categoryId, {
      default_team_id,
      auto_priority,
      self_service_enabled,
    });

    logInfo('Category routing rules updated', {
      categoryId,
      userId,
      defaultTeamId: default_team_id,
      autoPriority: auto_priority,
      selfServiceEnabled: self_service_enabled,
    });

    res.json({
      success: true,
      data: { category: updatedCategory },
      message: 'Routing rules updated successfully',
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    logError(error, {
      context: 'PATCH /categories/:id/routing',
      categoryId: req.params['id'],
      userId: req.user?.user_id,
      body: req.body,
    });

    const statusCode = error.statusCode || 500;
    const message = error.message || 'Failed to update routing rules';

    res.status(statusCode).json({
      success: false,
      error: error.code || 'ROUTING_RULES_UPDATE_ERROR',
      message,
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;