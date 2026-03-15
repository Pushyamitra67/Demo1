from django.db import models

class user(models.Model):
    uid=models.CharField(max_length=10)
    uname=models.CharField(max_length=50)
    email=models.EmailField()
    address=models.TextField()
    phno=models.IntegerField()
    
    def __str__(self):
        return self.uid
    

# Create your models here.
