import { Provider } from '../models/Provider.js';
import { AppError } from '../utils/AppError.js';

function validateId(id) {
  if (!/^[a-f\d]{24}$/i.test(id)) throw new AppError('Invalid ID format', 400);
}

export async function getAssignedPharmacyId(user, requestedId) {
  if (requestedId) validateId(requestedId);
  const pharmacy = await Provider.findOne({
    managedBy: user.id,
    type: 'pharmacy',
    isActive: true,
  }).select('_id');
  if (!pharmacy) throw new AppError('No pharmacy is linked to this account', 404);
  if (requestedId && pharmacy._id.toString() !== requestedId) {
    throw new AppError('You can only manage your own pharmacy', 403);
  }
  return pharmacy._id;
}
