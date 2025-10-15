import { BaseRepository } from '../../repositories/BaseRepository';
import { db } from '../../database/connection';

// Mock database
jest.mock('../../database/connection', () => ({
  db: {
    select: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    into: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    returning: jest.fn(),
    first: jest.fn(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    offset: jest.fn().mockReturnThis(),
    count: jest.fn().mockReturnThis(),
  },
}));

const mockDb = db as jest.Mocked<typeof db>;

// Create a test implementation of BaseRepository
class TestRepository extends BaseRepository<any> {
  constructor() {
    super('test_table');
  }
}

describe('BaseRepository', () => {
  let testRepository: TestRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    testRepository = new TestRepository();
  });

  const mockRecord = {
    id: 'test-123',
    name: 'Test Record',
    created_at: new Date(),
    updated_at: new Date(),
  };

  describe('findAll', () => {
    it('should return all records', async () => {
      const records = [mockRecord];
      mockDb.from.mockResolvedValue(records);

      const result = await testRepository.findAll();

      expect(result).toEqual(records);
      expect(mockDb.select).toHaveBeenCalledWith('*');
      expect(mockDb.from).toHaveBeenCalledWith('test_table');
    });

    it('should handle database errors', async () => {
      mockDb.from.mockRejectedValue(new Error('Database error'));

      await expect(testRepository.findAll())
        .rejects.toThrow('Database error');
    });
  });

  describe('findById', () => {
    it('should return record by id', async () => {
      mockDb.first.mockResolvedValue(mockRecord);

      const result = await testRepository.findById('test-123');

      expect(result).toEqual(mockRecord);
      expect(mockDb.where).toHaveBeenCalledWith('id', 'test-123');
      expect(mockDb.first).toHaveBeenCalled();
    });

    it('should return null if record not found', async () => {
      mockDb.first.mockResolvedValue(null);

      const result = await testRepository.findById('non-existent');

      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('should create new record', async () => {
      const createData = { name: 'New Record' };
      mockDb.returning.mockResolvedValue([mockRecord]);

      const result = await testRepository.create(createData);

      expect(result).toEqual(mockRecord);
      expect(mockDb.insert).toHaveBeenCalledWith(expect.objectContaining(createData));
      expect(mockDb.into).toHaveBeenCalledWith('test_table');
      expect(mockDb.returning).toHaveBeenCalledWith('*');
    });

    it('should add timestamps when creating', async () => {
      const createData = { name: 'New Record' };
      mockDb.returning.mockResolvedValue([mockRecord]);

      await testRepository.create(createData);

      expect(mockDb.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          ...createData,
          created_at: expect.any(Date),
          updated_at: expect.any(Date),
        })
      );
    });
  });

  describe('update', () => {
    it('should update existing record', async () => {
      const updateData = { name: 'Updated Record' };
      const updatedRecord = { ...mockRecord, ...updateData };
      mockDb.returning.mockResolvedValue([updatedRecord]);

      const result = await testRepository.update('test-123', updateData);

      expect(result).toEqual(updatedRecord);
      expect(mockDb.update).toHaveBeenCalledWith(
        expect.objectContaining({
          ...updateData,
          updated_at: expect.any(Date),
        })
      );
      expect(mockDb.where).toHaveBeenCalledWith('id', 'test-123');
    });

    it('should return null if record not found', async () => {
      mockDb.returning.mockResolvedValue([]);

      const result = await testRepository.update('non-existent', { name: 'Updated' });

      expect(result).toBeNull();
    });
  });

  describe('delete', () => {
    it('should delete record successfully', async () => {
      mockDb.where.mockResolvedValue(1); // 1 row affected

      const result = await testRepository.delete('test-123');

      expect(result).toBe(true);
      expect(mockDb.delete).toHaveBeenCalled();
      expect(mockDb.where).toHaveBeenCalledWith('id', 'test-123');
    });

    it('should return false if record not found', async () => {
      mockDb.where.mockResolvedValue(0); // 0 rows affected

      const result = await testRepository.delete('non-existent');

      expect(result).toBe(false);
    });
  });

  describe('findBy', () => {
    it('should find records by criteria', async () => {
      const records = [mockRecord];
      const criteria = { name: 'Test Record' };
      mockDb.from.mockResolvedValue(records);

      const result = await testRepository.findBy(criteria);

      expect(result).toEqual(records);
      expect(mockDb.where).toHaveBeenCalledWith(criteria);
    });

    it('should handle multiple criteria', async () => {
      const records = [mockRecord];
      const criteria = { name: 'Test Record', status: 'active' };
      mockDb.from.mockResolvedValue(records);

      const result = await testRepository.findBy(criteria);

      expect(result).toEqual(records);
      expect(mockDb.where).toHaveBeenCalledWith(criteria);
    });
  });

  describe('findOneBy', () => {
    it('should find single record by criteria', async () => {
      const criteria = { name: 'Test Record' };
      mockDb.first.mockResolvedValue(mockRecord);

      const result = await testRepository.findOneBy(criteria);

      expect(result).toEqual(mockRecord);
      expect(mockDb.where).toHaveBeenCalledWith(criteria);
      expect(mockDb.first).toHaveBeenCalled();
    });

    it('should return null if no record found', async () => {
      mockDb.first.mockResolvedValue(null);

      const result = await testRepository.findOneBy({ name: 'Non-existent' });

      expect(result).toBeNull();
    });
  });

  describe('count', () => {
    it('should return total count', async () => {
      mockDb.first.mockResolvedValue({ count: '10' });

      const result = await testRepository.count();

      expect(result).toBe(10);
      expect(mockDb.count).toHaveBeenCalledWith('* as count');
    });

    it('should return count with criteria', async () => {
      const criteria = { status: 'active' };
      mockDb.first.mockResolvedValue({ count: '5' });

      const result = await testRepository.count(criteria);

      expect(result).toBe(5);
      expect(mockDb.where).toHaveBeenCalledWith(criteria);
    });
  });

  describe('exists', () => {
    it('should return true if record exists', async () => {
      mockDb.first.mockResolvedValue({ count: '1' });

      const result = await testRepository.exists('test-123');

      expect(result).toBe(true);
      expect(mockDb.where).toHaveBeenCalledWith('id', 'test-123');
    });

    it('should return false if record does not exist', async () => {
      mockDb.first.mockResolvedValue({ count: '0' });

      const result = await testRepository.exists('non-existent');

      expect(result).toBe(false);
    });
  });

  describe('paginate', () => {
    it('should return paginated results', async () => {
      const records = [mockRecord];
      mockDb.limit.mockResolvedValue(records);
      mockDb.first.mockResolvedValue({ count: '25' });

      const result = await testRepository.paginate(2, 10);

      expect(result).toEqual({
        data: records,
        total: 25,
        page: 2,
        limit: 10,
        totalPages: 3,
      });
      expect(mockDb.limit).toHaveBeenCalledWith(10);
      expect(mockDb.offset).toHaveBeenCalledWith(10);
    });

    it('should handle pagination with criteria', async () => {
      const records = [mockRecord];
      const criteria = { status: 'active' };
      mockDb.limit.mockResolvedValue(records);
      mockDb.first.mockResolvedValue({ count: '15' });

      const result = await testRepository.paginate(1, 10, criteria);

      expect(result).toEqual({
        data: records,
        total: 15,
        page: 1,
        limit: 10,
        totalPages: 2,
      });
      expect(mockDb.where).toHaveBeenCalledWith(criteria);
    });
  });

  describe('bulkCreate', () => {
    it('should create multiple records', async () => {
      const createData = [
        { name: 'Record 1' },
        { name: 'Record 2' },
      ];
      const createdRecords = [
        { ...mockRecord, name: 'Record 1' },
        { ...mockRecord, name: 'Record 2' },
      ];
      mockDb.returning.mockResolvedValue(createdRecords);

      const result = await testRepository.bulkCreate(createData);

      expect(result).toEqual(createdRecords);
      expect(mockDb.insert).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ name: 'Record 1' }),
          expect.objectContaining({ name: 'Record 2' }),
        ])
      );
    });

    it('should add timestamps to all records', async () => {
      const createData = [{ name: 'Record 1' }, { name: 'Record 2' }];
      mockDb.returning.mockResolvedValue([]);

      await testRepository.bulkCreate(createData);

      expect(mockDb.insert).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            name: 'Record 1',
            created_at: expect.any(Date),
            updated_at: expect.any(Date),
          }),
          expect.objectContaining({
            name: 'Record 2',
            created_at: expect.any(Date),
            updated_at: expect.any(Date),
          }),
        ])
      );
    });
  });

  describe('bulkUpdate', () => {
    it('should update multiple records', async () => {
      const updateData = { status: 'inactive' };
      const criteria = { category: 'test' };
      mockDb.where.mockResolvedValue(3); // 3 rows affected

      const result = await testRepository.bulkUpdate(criteria, updateData);

      expect(result).toBe(3);
      expect(mockDb.update).toHaveBeenCalledWith(
        expect.objectContaining({
          ...updateData,
          updated_at: expect.any(Date),
        })
      );
      expect(mockDb.where).toHaveBeenCalledWith(criteria);
    });
  });

  describe('bulkDelete', () => {
    it('should delete multiple records', async () => {
      const criteria = { status: 'inactive' };
      mockDb.where.mockResolvedValue(5); // 5 rows affected

      const result = await testRepository.bulkDelete(criteria);

      expect(result).toBe(5);
      expect(mockDb.delete).toHaveBeenCalled();
      expect(mockDb.where).toHaveBeenCalledWith(criteria);
    });
  });
});