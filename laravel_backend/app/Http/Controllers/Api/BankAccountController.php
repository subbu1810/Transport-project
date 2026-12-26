<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BankAccount;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class BankAccountController extends Controller
{
    /**
     * List all stored bank account details.
     */
    public function index(Request $request): JsonResponse
    {
        try {
            $query = BankAccount::query()
                ->orderByDesc('is_default')
                ->orderByDesc('id');

            if ($request->boolean('active_only')) {
                $query->where('is_active', true);
            }

            return response()->json([
                'success' => true,
                'data' => $query->get(),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Failed to fetch bank accounts: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Store a new bank account record.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'bank_name' => 'required|string|max:150',
            'account_number' => 'required|string|max:64',
            'holder_name' => 'required|string|max:150',
            'ifsc_code' => 'required|string|max:32',
            'note' => 'nullable|string|max:1000',
            'is_default' => 'sometimes|boolean',
            'is_active' => 'sometimes|boolean',
        ]);

        try {
            $account = DB::transaction(function () use ($validated) {
                $isFirst = BankAccount::count() === 0;
                $makeDefault = ($validated['is_default'] ?? false) || $isFirst;

                if ($makeDefault) {
                    BankAccount::query()->update(['is_default' => false]);
                }

                return BankAccount::create([
                    'bank_name' => trim($validated['bank_name']),
                    'account_number' => trim($validated['account_number']),
                    'holder_name' => trim($validated['holder_name']),
                    'ifsc_code' => strtoupper(trim($validated['ifsc_code'])),
                    'note' => isset($validated['note']) ? trim($validated['note']) : null,
                    'is_default' => $makeDefault,
                    'is_active' => $validated['is_active'] ?? true,
                ]);
            });

            return response()->json([
                'success' => true,
                'message' => 'Bank account added successfully',
                'data' => $account,
            ], 201);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Failed to save bank account: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Update an existing bank account record.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $account = BankAccount::find($id);
        if (!$account) {
            return response()->json([
                'success' => false,
                'message' => 'Bank account not found',
            ], 404);
        }

        $validated = $request->validate([
            'bank_name' => 'required|string|max:150',
            'account_number' => 'required|string|max:64',
            'holder_name' => 'required|string|max:150',
            'ifsc_code' => 'required|string|max:32',
            'note' => 'nullable|string|max:1000',
            'is_default' => 'sometimes|boolean',
            'is_active' => 'sometimes|boolean',
        ]);

        try {
            $updated = DB::transaction(function () use ($account, $validated) {
                $makeDefault = $validated['is_default'] ?? $account->is_default;
                if ($makeDefault) {
                    BankAccount::where('id', '!=', $account->id)->update(['is_default' => false]);
                }

                $account->update([
                    'bank_name' => trim($validated['bank_name']),
                    'account_number' => trim($validated['account_number']),
                    'holder_name' => trim($validated['holder_name']),
                    'ifsc_code' => strtoupper(trim($validated['ifsc_code'])),
                    'note' => isset($validated['note']) ? trim($validated['note']) : null,
                    'is_default' => $makeDefault,
                    'is_active' => $validated['is_active'] ?? $account->is_active,
                ]);

                return $account->fresh();
            });

            return response()->json([
                'success' => true,
                'message' => 'Bank account updated successfully',
                'data' => $updated,
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Failed to update bank account: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Mark a bank account as default.
     */
    public function setDefault($id): JsonResponse
    {
        $account = BankAccount::find($id);
        if (!$account) {
            return response()->json([
                'success' => false,
                'message' => 'Bank account not found',
            ], 404);
        }

        try {
            DB::transaction(function () use ($account) {
                BankAccount::where('id', '!=', $account->id)->update(['is_default' => false]);
                $account->update(['is_default' => true]);
            });

            return response()->json([
                'success' => true,
                'message' => 'Default bank account updated',
                'data' => $account->fresh(),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Failed to set default bank account: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Delete a bank account record.
     */
    public function destroy($id): JsonResponse
    {
        $account = BankAccount::find($id);
        if (!$account) {
            return response()->json([
                'success' => false,
                'message' => 'Bank account not found',
            ], 404);
        }

        try {
            DB::transaction(function () use ($account) {
                $wasDefault = $account->is_default;
                $account->delete();

                if ($wasDefault) {
                    $next = BankAccount::orderByDesc('id')->first();
                    if ($next) {
                        $next->update(['is_default' => true]);
                    }
                }
            });

            return response()->json([
                'success' => true,
                'message' => 'Bank account deleted successfully',
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Failed to delete bank account: ' . $e->getMessage(),
            ], 500);
        }
    }
}
