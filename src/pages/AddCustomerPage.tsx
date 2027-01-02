import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, UserPlus, ArrowLeft } from 'lucide-react';
import { fintrackService } from '../services/fintrackService';
import type { Customer } from '../types';
import { PageHeader } from '../components/PageHeader';
import { FormField } from '../components/FormControls';
import { useToast } from '../hooks/useToast';
import { extractMobilePrefill } from '../utils/customerLookup';

const schema = z.object({
  fullName: z.string().min(2, 'Full name is required (min 2 characters).'),
  mobileNumber: z
    .string()
    .regex(/^\d{10}$/, 'Enter a valid 10-digit mobile number.'),
  alternateMobileNumber: z
    .string()
    .optional()
    .refine((v) => !v || /^\d{10}$/.test(v), 'Enter a valid 10-digit alternate mobile number.'),
  email: z.string().optional().refine((v) => !v || z.string().email().safeParse(v).success, 'Enter a valid email.'),
  address: z.string().min(5, 'Address is required.'),
  city: z.string().min(2, 'City is required.'),
  state: z.string().min(2, 'State is required.'),
  pincode: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode.'),
  aadhaarRef: z.string().min(4, 'Enter a masked Aadhaar / document reference (e.g., XXXX-XXXX-1234).'),
  panRef: z.string().min(4, 'Enter a masked PAN / document reference (e.g., DEMO-X****12A).'),
  aadhaarStatus: z.enum(['Not Submitted', 'Pending', 'Verified', 'Rejected', 'Expired']),
  panStatus: z.enum(['Not Submitted', 'Pending', 'Verified', 'Rejected', 'Expired']),
  assignedStaffId: z.string().optional(),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export function AddCustomerPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const qc = useQueryClient();
  const { showToast } = useToast();

  const stateMobile = (location.state as { prefillMobile?: string } | null)?.prefillMobile ?? '';
  const queryMobile = searchParams.get('mobile') ?? '';
  const prefillMobile = extractMobilePrefill(stateMobile || queryMobile);

  const [duplicateCustomer, setDuplicateCustomer] = useState<Customer | null>(null);
  const [submitError, setSubmitError] = useState('');

  const staffQ = useQuery({
    queryKey: ['staff-list'],
    queryFn: () => fintrackService.getStaff(),
  });

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      mobileNumber: prefillMobile,
      aadhaarStatus: 'Pending',
      panStatus: 'Pending',
      state: 'Karnataka',
    },
  });

  const mobileValue = watch('mobileNumber');

  useEffect(() => {
    let active = true;
    const check = async () => {
      if (mobileValue && /^\d{10}$/.test(mobileValue)) {
        const dup = await fintrackService.checkDuplicateMobile(mobileValue);
        if (active) setDuplicateCustomer(dup);
      } else {
        setDuplicateCustomer(null);
      }
    };
    check();
    return () => {
      active = false;
    };
  }, [mobileValue]);

  const onSubmit = async (values: FormValues) => {
    setSubmitError('');
    try {
      const created = await fintrackService.createCustomer(values);
      await qc.invalidateQueries({ queryKey: ['customers'] });
      await qc.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      showToast(`Customer ${created.fullName} registered (${created.customerId})`);
      navigate(`/customers/${created.id}`, { replace: true });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to register customer.');
    }
  };

  return (
    <div>
      <PageHeader
        title="Add New Customer"
        description="Register a customer profile. A unique Customer ID (FT-XXXX) is generated automatically in this prototype."
        breadcrumbs={[
          { label: 'Dashboard', to: '/' },
          { label: 'Customers', to: '/customers' },
          { label: 'Add Customer' },
        ]}
        actions={
          <button type="button" onClick={() => navigate('/customers')} className="ft-btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            Back to Directory
          </button>
        }
      />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 max-w-4xl">
        {submitError && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{submitError}</span>
          </div>
        )}

        {duplicateCustomer && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>Duplicate mobile number detected!</strong>{' '}
                {duplicateCustomer.mobileNumber} is already registered to{' '}
                <strong>{duplicateCustomer.fullName}</strong> ({duplicateCustomer.customerId}).
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/customers/${duplicateCustomer.id}`)}
              className="ft-btn-secondary text-xs py-1.5 px-2.5 shrink-0"
            >
              Open Existing Profile
            </button>
          </div>
        )}

        {/* Basic Information */}
        <div className="ft-card p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4 pb-2 border-b border-slate-100">
            Personal & Contact Details
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label="Full Name" required error={errors.fullName?.message}>
              <input {...register('fullName')} placeholder="e.g., Ramesh Iyer" className="ft-input" />
            </FormField>
            <FormField
              label="Mobile Number"
              required
              error={errors.mobileNumber?.message}
              hint="10-digit primary number (checked for duplicates)"
            >
              <input
                {...register('mobileNumber')}
                placeholder="e.g., 9876500001"
                maxLength={10}
                className="ft-input"
              />
            </FormField>
            <FormField label="Alternative Mobile Number" error={errors.alternateMobileNumber?.message}>
              <input
                {...register('alternateMobileNumber')}
                placeholder="Optional 10-digit number"
                maxLength={10}
                className="ft-input"
              />
            </FormField>
            <FormField label="Email Address (Optional)" error={errors.email?.message}>
              <input
                {...register('email')}
                placeholder="customer@example.invalid"
                className="ft-input"
              />
            </FormField>
            <FormField label="Address" required error={errors.address?.message} className="md:col-span-2">
              <input {...register('address')} placeholder="Street address, area, landmark" className="ft-input" />
            </FormField>
            <FormField label="City" required error={errors.city?.message}>
              <input {...register('city')} placeholder="e.g., Bengaluru" className="ft-input" />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="State" required error={errors.state?.message}>
                <input {...register('state')} className="ft-input" />
              </FormField>
              <FormField label="Pincode" required error={errors.pincode?.message}>
                <input {...register('pincode')} maxLength={6} placeholder="560001" className="ft-input" />
              </FormField>
            </div>
          </div>
        </div>

        {/* KYC References */}
        <div className="ft-card p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">
            KYC Document References (Masked / Fictional Demo Values)
          </h2>
          <p className="text-xs text-slate-500 mb-4 pb-2 border-b border-slate-100">
            Do not enter real Aadhaar or PAN numbers in this prototype. Statuses reflect internal
            manual review only, not official government verification.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              label="Aadhaar Number / Secure Reference"
              required
              error={errors.aadhaarRef?.message}
            >
              <input {...register('aadhaarRef')} placeholder="XXXX-XXXX-1234" className="ft-input" />
            </FormField>
            <FormField label="Aadhaar Verification Status" required>
              <select {...register('aadhaarStatus')} className="ft-select">
                <option value="Not Submitted">Not Submitted</option>
                <option value="Pending">Pending</option>
                <option value="Verified">Verified (Manual)</option>
                <option value="Rejected">Rejected</option>
                <option value="Expired">Expired</option>
              </select>
            </FormField>
            <FormField label="PAN Number / Secure Reference" required error={errors.panRef?.message}>
              <input {...register('panRef')} placeholder="DEMO-X****12A" className="ft-input" />
            </FormField>
            <FormField label="PAN Verification Status" required>
              <select {...register('panStatus')} className="ft-select">
                <option value="Not Submitted">Not Submitted</option>
                <option value="Pending">Pending</option>
                <option value="Verified">Verified (Manual)</option>
                <option value="Rejected">Rejected</option>
                <option value="Expired">Expired</option>
              </select>
            </FormField>
          </div>
        </div>

        {/* Assignment & Notes */}
        <div className="ft-card p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4 pb-2 border-b border-slate-100">
            Internal Assignment & Notes
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label="Assigned Staff Member">
              <select {...register('assignedStaffId')} className="ft-select">
                {(staffQ.data ?? [])
                  .filter((s) => s.status === 'Active')
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.role})
                    </option>
                  ))}
              </select>
            </FormField>
            <FormField label="Notes" className="md:col-span-2">
              <textarea
                {...register('notes')}
                rows={3}
                placeholder="Any operational notes about this customer..."
                className="ft-input"
              />
            </FormField>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <button type="button" onClick={() => navigate('/customers')} className="ft-btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={isSubmitting || Boolean(duplicateCustomer)} className="ft-btn-primary">
            <UserPlus className="h-4 w-4" />
            {isSubmitting ? 'Registering...' : 'Register Customer'}
          </button>
        </div>
      </form>
    </div>
  );
}
