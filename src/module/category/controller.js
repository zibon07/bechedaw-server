import { AppError } from "../../utils/AppError.js";
import { toObjectId, validateBody } from "../../utils/validate.js";
import { categoryHasListingsInDB } from "../listing/model.js";
import {
  createCategoryInDB,
  deleteCategoryFromDB,
  getCategoriesFromDB,
  getCategoryByIdFromDB,
  updateCategoryInDB,
} from "./model.js";

const CATEGORY_SCHEMA = {
  name: { type: "string", label: "Name", min: 2, max: 40 },
  description: { type: "string", label: "Description", min: 5, max: 200 },
  image: { type: "url", label: "Image" },
  isActive: { type: "boolean", label: "Active status", optional: true },
};

// The unique index on name reports a clash as error code 11000.
function rethrowDuplicateName(error) {
  if (error.code === 11000) {
    throw new AppError(409, "A category with this name already exists");
  }
  throw error;
}

export async function getCategories(_req, res) {
  res.json({ success: true, data: await getCategoriesFromDB({ isActive: true }) });
}

export async function getAllCategories(_req, res) {
  res.json({ success: true, data: await getCategoriesFromDB() });
}

export async function createCategory(req, res) {
  const data = validateBody(req.body, CATEGORY_SCHEMA);
  const category = await createCategoryInDB({ isActive: true, ...data }).catch(
    rethrowDuplicateName
  );
  res.status(201).json({ success: true, message: "Category created", data: category });
}

export async function updateCategory(req, res) {
  const id = toObjectId(req.params.id, "category ID");
  const data = validateBody(req.body, CATEGORY_SCHEMA, { partial: true });
  const category = await updateCategoryInDB(id, data).catch(rethrowDuplicateName);
  if (!category) throw new AppError(404, "Category not found");
  res.json({ success: true, message: "Category updated", data: category });
}

export async function deleteCategory(req, res) {
  const id = toObjectId(req.params.id, "category ID");
  if (!(await getCategoryByIdFromDB(id))) throw new AppError(404, "Category not found");
  if (await categoryHasListingsInDB(id)) {
    throw new AppError(
      409,
      "This category has listings and cannot be deleted. Deactivate it instead."
    );
  }
  await deleteCategoryFromDB(id);
  res.json({ success: true, message: "Category deleted" });
}
