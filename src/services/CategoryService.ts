import { CategoryRepository } from '../repositories/CategoryRepository';
import { Category } from '../types/database';
import { validate, createCategorySchema, updateCategorySchema } from '../validation';
import { cacheService } from './CacheService';

export class CategoryServiceError extends Error {
  public code: string;
  public statusCode: number;

  constructor(message: string, code: string, statusCode: number = 500) {
    super(message);
    this.name = 'CategoryServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class CategoryService {
  private categoryRepository: CategoryRepository;

  constructor() {
    this.categoryRepository = new CategoryRepository();
  }

  /**
   * Get all categories (with caching)
   */
  async getAllCategories(): Promise<Category[]> {
    try {
      // Try to get from cache first
      const cachedCategories = await cacheService.getCachedAllCategories();
      if (cachedCategories) {
        return cachedCategories;
      }

      const categories = await this.categoryRepository.findAll();
      
      // Cache the categories
      await cacheService.cacheAllCategories(categories);
      
      return categories;
    } catch (error) {
      throw new CategoryServiceError(
        `Failed to retrieve categories: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'CATEGORIES_RETRIEVAL_ERROR',
        500
      );
    }
  }

  /**
   * Get category by ID (with caching)
   */
  async getCategoryById(categoryId: string): Promise<Category> {
    try {
      if (!categoryId || typeof categoryId !== 'string') {
        throw new CategoryServiceError(
          'Invalid category ID provided',
          'INVALID_CATEGORY_ID',
          400
        );
      }

      // Try to get from cache first
      const cachedCategory = await cacheService.getCachedCategory(categoryId);
      if (cachedCategory) {
        return cachedCategory;
      }

      const category = await this.categoryRepository.findById(categoryId);
      
      if (!category) {
        throw new CategoryServiceError(
          `Category with ID ${categoryId} not found`,
          'CATEGORY_NOT_FOUND',
          404
        );
      }

      // Cache the category
      await cacheService.cacheCategory(category);

      return category;
    } catch (error) {
      if (error instanceof CategoryServiceError) {
        throw error;
      }
      
      throw new CategoryServiceError(
        `Failed to retrieve category: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'CATEGORY_RETRIEVAL_ERROR',
        500
      );
    }
  }

  /**
   * Get category by name
   */
  async getCategoryByName(categoryName: string): Promise<Category | null> {
    try {
      if (!categoryName || typeof categoryName !== 'string') {
        throw new CategoryServiceError(
          'Invalid category name provided',
          'INVALID_CATEGORY_NAME',
          400
        );
      }

      return await this.categoryRepository.findByName(categoryName);
    } catch (error) {
      if (error instanceof CategoryServiceError) {
        throw error;
      }
      
      throw new CategoryServiceError(
        `Failed to retrieve category by name: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'CATEGORY_RETRIEVAL_ERROR',
        500
      );
    }
  }

  /**
   * Get categories with their default teams
   */
  async getCategoriesWithTeams(): Promise<Array<Category & { team_name?: string }>> {
    try {
      return await this.categoryRepository.getCategoriesWithTeams();
    } catch (error) {
      throw new CategoryServiceError(
        `Failed to retrieve categories with teams: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'CATEGORIES_WITH_TEAMS_ERROR',
        500
      );
    }
  }

  /**
   * Get categories by team
   */
  async getCategoriesByTeam(teamId: string): Promise<Category[]> {
    try {
      if (!teamId || typeof teamId !== 'string') {
        throw new CategoryServiceError(
          'Invalid team ID provided',
          'INVALID_TEAM_ID',
          400
        );
      }

      return await this.categoryRepository.getCategoriesByTeam(teamId);
    } catch (error) {
      if (error instanceof CategoryServiceError) {
        throw error;
      }
      
      throw new CategoryServiceError(
        `Failed to retrieve categories by team: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'CATEGORIES_BY_TEAM_ERROR',
        500
      );
    }
  }

  /**
   * Get self-service enabled categories
   */
  async getSelfServiceCategories(): Promise<Category[]> {
    try {
      return await this.categoryRepository.getSelfServiceCategories();
    } catch (error) {
      throw new CategoryServiceError(
        `Failed to retrieve self-service categories: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'SELF_SERVICE_CATEGORIES_ERROR',
        500
      );
    }
  }

  /**
   * Create a new category
   */
  async createCategory(categoryData: {
    category_id: string;
    category_name: string;
    default_team_id?: string;
    auto_priority?: 'low' | 'medium' | 'high' | 'critical';
    self_service_enabled?: boolean;
  }): Promise<Category> {
    try {
      // Validate input data
      const validatedData = validate(categoryData, createCategorySchema);

      // Check if category already exists
      const existingCategory = await this.categoryRepository.findById(validatedData.category_id);
      if (existingCategory) {
        throw new CategoryServiceError(
          `Category with ID ${validatedData.category_id} already exists`,
          'CATEGORY_ALREADY_EXISTS',
          409
        );
      }

      // Check if category name already exists
      const existingCategoryByName = await this.categoryRepository.findByName(validatedData.category_name);
      if (existingCategoryByName) {
        throw new CategoryServiceError(
          `Category with name "${validatedData.category_name}" already exists`,
          'CATEGORY_NAME_EXISTS',
          409
        );
      }

      const category = await this.categoryRepository.create(validatedData);
      
      if (!category) {
        throw new CategoryServiceError(
          'Failed to create category',
          'CATEGORY_CREATION_FAILED',
          500
        );
      }

      // Invalidate category caches and cache the new category
      await cacheService.invalidateCategoryCaches();
      await cacheService.cacheCategory(category);

      return category;
    } catch (error) {
      if (error instanceof CategoryServiceError) {
        throw error;
      }
      
      throw new CategoryServiceError(
        `Failed to create category: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'CATEGORY_CREATION_ERROR',
        500
      );
    }
  }

  /**
   * Update a category
   */
  async updateCategory(categoryId: string, updateData: {
    category_name?: string;
    default_team_id?: string;
    auto_priority?: 'low' | 'medium' | 'high' | 'critical';
    self_service_enabled?: boolean;
  }): Promise<Category> {
    try {
      if (!categoryId || typeof categoryId !== 'string') {
        throw new CategoryServiceError(
          'Invalid category ID provided',
          'INVALID_CATEGORY_ID',
          400
        );
      }

      // Validate input data
      const validatedData = validate(updateData, updateCategorySchema);

      // Check if category exists
      const existingCategory = await this.categoryRepository.findById(categoryId);
      if (!existingCategory) {
        throw new CategoryServiceError(
          `Category with ID ${categoryId} not found`,
          'CATEGORY_NOT_FOUND',
          404
        );
      }

      // Check if category name already exists (if updating name)
      if (validatedData.category_name && validatedData.category_name !== existingCategory.category_name) {
        const existingCategoryByName = await this.categoryRepository.findByName(validatedData.category_name);
        if (existingCategoryByName) {
          throw new CategoryServiceError(
            `Category with name "${validatedData.category_name}" already exists`,
            'CATEGORY_NAME_EXISTS',
            409
          );
        }
      }

      const updatedCategory = await this.categoryRepository.update(categoryId, validatedData);
      
      if (!updatedCategory) {
        throw new CategoryServiceError(
          'Failed to update category',
          'CATEGORY_UPDATE_FAILED',
          500
        );
      }

      // Invalidate category caches and cache the updated category
      await cacheService.invalidateCategoryCaches(categoryId);
      await cacheService.cacheCategory(updatedCategory);

      return updatedCategory;
    } catch (error) {
      if (error instanceof CategoryServiceError) {
        throw error;
      }
      
      throw new CategoryServiceError(
        `Failed to update category: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'CATEGORY_UPDATE_ERROR',
        500
      );
    }
  }

  /**
   * Delete a category
   */
  async deleteCategory(categoryId: string): Promise<boolean> {
    try {
      if (!categoryId || typeof categoryId !== 'string') {
        throw new CategoryServiceError(
          'Invalid category ID provided',
          'INVALID_CATEGORY_ID',
          400
        );
      }

      // Check if category exists
      const existingCategory = await this.categoryRepository.findById(categoryId);
      if (!existingCategory) {
        throw new CategoryServiceError(
          `Category with ID ${categoryId} not found`,
          'CATEGORY_NOT_FOUND',
          404
        );
      }

      const deleted = await this.categoryRepository.delete(categoryId);
      
      if (!deleted) {
        throw new CategoryServiceError(
          'Failed to delete category',
          'CATEGORY_DELETION_FAILED',
          500
        );
      }

      // Invalidate category caches after deletion
      await cacheService.invalidateCategoryCaches(categoryId);

      return deleted;
    } catch (error) {
      if (error instanceof CategoryServiceError) {
        throw error;
      }
      
      throw new CategoryServiceError(
        `Failed to delete category: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'CATEGORY_DELETION_ERROR',
        500
      );
    }
  }

  /**
   * Update category routing rules
   */
  async updateRoutingRules(
    categoryId: string,
    rules: {
      default_team_id?: string;
      auto_priority?: 'low' | 'medium' | 'high' | 'critical';
      self_service_enabled?: boolean;
    }
  ): Promise<Category> {
    try {
      if (!categoryId || typeof categoryId !== 'string') {
        throw new CategoryServiceError(
          'Invalid category ID provided',
          'INVALID_CATEGORY_ID',
          400
        );
      }

      // Check if category exists
      const existingCategory = await this.categoryRepository.findById(categoryId);
      if (!existingCategory) {
        throw new CategoryServiceError(
          `Category with ID ${categoryId} not found`,
          'CATEGORY_NOT_FOUND',
          404
        );
      }

      const updatedCategory = await this.categoryRepository.updateRoutingRules(categoryId, rules);
      
      if (!updatedCategory) {
        throw new CategoryServiceError(
          'Failed to update routing rules',
          'ROUTING_RULES_UPDATE_FAILED',
          500
        );
      }

      return updatedCategory;
    } catch (error) {
      if (error instanceof CategoryServiceError) {
        throw error;
      }
      
      throw new CategoryServiceError(
        `Failed to update routing rules: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'ROUTING_RULES_UPDATE_ERROR',
        500
      );
    }
  }

  /**
   * Check if category exists
   */
  async categoryExists(categoryId: string): Promise<boolean> {
    try {
      if (!categoryId || typeof categoryId !== 'string') {
        return false;
      }

      return await this.categoryRepository.exists(categoryId);
    } catch (error) {
      throw new CategoryServiceError(
        `Failed to check category existence: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'CATEGORY_EXISTENCE_CHECK_ERROR',
        500
      );
    }
  }
}