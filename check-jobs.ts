import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const jobs = await prisma.job.findMany({
    include: {
      store: true,
      courier: true,
      expenses: {
        include: {
          reimbursementAllocations: true,
        },
      },
      giftCards: true,
      servicePayments: true,
    },
    orderBy: { purchaseDate: 'desc' },
  });

  console.log('Total jobs:', jobs.length);
  console.log('\nJobs data:');
  jobs.forEach((job) => {
    console.log('\n---');
    console.log('Job Reference:', job.jobReference);
    console.log('Agreed Service Fee:', job.agreedServiceFee);
    console.log('Service Payments:', job.servicePayments);
    console.log('Expenses:', job.expenses);
    
    const totalServicePayments = job.servicePayments ? job.servicePayments.reduce((sum, sp) => sum + Number(sp.amount), 0) : 0;
    console.log('Total Service Payments:', totalServicePayments);
    
    const agentExpenses = job.expenses ? job.expenses.filter((e) => e.paidBy === 'AGENT') : [];
    console.log('Agent Expenses:', agentExpenses);
    
    let totalReimbursements = 0;
    if (agentExpenses.length > 0) {
      agentExpenses.forEach((expense) => {
        if (expense.reimbursementAllocations && expense.reimbursementAllocations.length > 0) {
          expense.reimbursementAllocations.forEach((allocation) => {
            totalReimbursements += Number(allocation.allocatedAmount);
          });
        }
      });
    }
    console.log('Total Reimbursements:', totalReimbursements);
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
