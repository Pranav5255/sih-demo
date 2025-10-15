import { CategoryService, CategoryServiceError } from '../../services/CategoryService';
import { CategoryRepository } from '../../repositories/CategoryRepository';
import { cacheService } from '../../services/CacheService';

// Mock dependencies
jest.mock('../../repositories/CategoryRepository');
jest.mock('../../services/CacheService', () => ({
  cacheService: {
    get: jest.fn(),
    set: jest.fn(),
    invalidate: jest.fn(),
  },
}));

const MockCategoryRepository = CategoryRepository as jest.MockedClass<typeof CategoryRepository>;
const mockCacheService = cacheService as jest.Mocked<typeof cacheService>;

describe('CategoryService', () => {
  let categoryService: CategoryService;
  let mockCategoryRepository: jest.Mocked<CategoryRepository>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockCategoryRepository = new MockCategoryRepository() as jest.Mocked<CategoryRepository>;
    categoryService = new CategoryService();
    (categoryService as any).categoryRepository = mockCategoryRepository;
  });

  const mockCategory = {
    category_id: 'hardware-issues',
    category_name: 'Hardware Issues',
    default_team_id: 'infrastructure-team',
    auto_priority: 'medium' as const,
    self_service_enabled: false,
    created_at: new Date(),
    updated_at: new Date(),
  };

  describe('getAllCategories', () => {
    it('should return cached categories if available', async () => {
      const cachedCategories = [mockCategory];
      mockCacheService.get.mockResolvedValue(cachedCategories);

      const result = await categoryService.getAllCategories();

      expect(result).toEqual(cachedCategories);
      expect(mockCacheService.get).toHaveBeenCalledWith('categories:all');
      expect(mockCategoryRepository.findAll).not.toHaveBeenCalled();
    });

    it('should fetch from database and cache if not cached', async () => {
      const categories = [mockCategory];
      mockCacheService.get.mockResolvedValue(null);
      mockCategoryRepository.findAll.mockResolvedValue(categories);

      const result = await categoryService.getAllCategories();

      expect(result).toEqual(categories);
      expect(mockCategoryRepository.findAll).toHaveBeenCalled();
      expect(mockCacheService.set).toHaveBeenCalledWith('categories:all', categories, 3600);
    });

    it('should handle database errors', async () => {
      mockCacheService.get.mockResolvedValue(null);
      mockCategoryRepository.findAll.mockRejectedValue(new Error('Database error'));

      await expect(categoryService.getAllCategories())
        .rejects.toThrow(CategoryServiceError);
    });
  });

  describe('getCategoryById', () => {
    it('should return category by id', async () => {
      mockCategoryRepository.findById.mockResolvedValue(mockCategory);

      const result = await categoryService.getCategoryById('hardware-issues');

      expect(result).toEqual(mockCategory);
      expect(mockCategoryRepository.findById).toHaveBeenCalledWith('hardware-issues');
    });

    it('should throw error if category not found', async () => {
      mockCategoryRepository.findById.mockResolvedValue(null);

      await expect(categoryService.getCategoryById('non-existent'))
        .rejects.toThrow(CategoryServiceError);
    });
  });

  describe('createCategory', () => {
    const newCategoryData = {
      category_id: 'new-category',
      category_name: 'New Category',
      default_team_id: 'team-1',
      auto_priority: 'medium' as const,
      self_service_enabled: true,
    };

    it('should create category successfully', async () => {
      mockCategoryRepository.findById.mockResolvedValue(null);
      mockCategoryRepository.create.mockResolvedValue({
        ...newCategoryData,
        created_at: new Date(),
        updated_at: new Date(),
      });

      const result = await categoryService.createCategory(newCategoryData);

      expect(result).toEqual(expect.objectContaining(newCategoryData));
      expect(mockCategoryRepository.create).toHaveBeenCalledWith(newCategoryData);
      expect(mockCacheService.invalidate).toHaveBeenCalledWith('categories:all');
    });

    it('should throw error if category already exists', async () => {
      mockCategoryRepository.findById.mockResolvedValue(mockCategory);

      await expect(categoryService.createCategory(newCategoryData))
        .rejects.toThrow(CategoryServiceError);
    });
  });

  describe('updateCategory', () => {
    const updateData = {
      category_name: 'Updated Category',
      auto_priority: 'high' as const,
    };

    it('should update category successfully', async () => {
      const updatedCategory = { ...mockCategory, ...updateData };
      mockCategoryRepository.findById.mockResolvedValue(mockCategory);
      mockCategoryRepository.update.mockResolvedValue(updatedCategory);

      const result = await categoryService.updateCategory('hardware-issues', updateData);

      expect(result).toEqual(updatedCategory);
      expect(mockCategoryRepository.update).toHaveBeenCalledWith('hardware-issues', updateData);
      expect(mockCacheService.invalidate).toHaveBeenCalledWith('categories:all');
    });

    it('should throw error if category not found', async () => {
      mockCategoryRepository.findById.mockResolvedValue(null);

      await expect(categoryService.updateCategory('non-existent', updateData))
        .rejects.toThrow(CategoryServiceError);
    });
  });

  describe('deleteCategory', () => {
    it('should delete category successfully', async () => {
      mockCategoryRepository.findById.mockResolvedValue(mockCategory);
      mockCategoryRepository.delete.mockResolvedValue(true);

      await categoryService.deleteCategory('hardware-issues');

      expect(mockCategoryRepository.delete).toHaveBeenCalledWith('hardware-issues');
      expect(mockCacheService.invalidate).toHaveBeenCalledWith('categories:all');
    });

    it('should throw error if category not found', async () => {
      mockCategoryRepository.findById.mockResolvedValue(null);

      await expect(categoryService.deleteCategory('non-existent'))
        .rejects.toThrow(CategoryServiceError);
    });
  });

  describe('getCategoriesForTeam', () => {
    it('should return categories for specific team', async () => {
      const teamCategories = [mockCategory];
      mockCacheService.get.mockResolvedValue(null);
      mockCategoryRepository.findByTeam.mockResolvedValue(teamCategories);

      const result = await categoryService.getCategoriesForTeam('infrastructure-team');

      expect(result).toEqual(teamCategories);
      expect(mockCategoryRepository.findByTeam).toHaveBeenCalledWith('infrastructure-team');
      expect(mockCacheService.set).toHaveBeenCalledWith(
        'categories:team:infrastructure-team',
        teamCategories,
        1800
      );
    });
  });

  describe('getSelfServiceCategories', () => {
    it('should return self-service enabled categories', async () => {
      const selfServiceCategory = { ...mockCategory, self_service_enabled: true };
      mockCacheService.get.mockResolvedValue(null);
      mockCategoryRepository.findSelfServiceEnabled.mockResolvedValue([selfServiceCategory]);

      const result = await categoryService.getSelfServiceCategories();

      expect(result).toEqual([selfServiceCategory]);
      expect(mockCategoryRepository.findSelfServiceEnabled).toHaveBeenCalled();
      expect(mockCacheService.set).toHaveBeenCalledWith(
        'categories:self-service',
        [selfServiceCategory],
        1800
      );
    });
  });
});